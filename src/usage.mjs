import { spawn } from 'node:child_process';
import { checkAccount, codexEnv } from './accounts.mjs';

export function normalizeUsage(result, now = Date.now()) {
  const snapshot = result?.rateLimits;
  if (!snapshot || typeof snapshot !== 'object') throw new Error('Unsupported usage response');
  const buckets = Object.entries(result.rateLimitsByLimitId ?? {});
  if (!buckets.length) buckets.push([snapshot.limitId ?? 'codex', snapshot]);
  const limits = buckets.flatMap(([id, value]) => {
    if (!value || typeof value !== 'object') return [];
    return ['primary','secondary'].flatMap(slot => {
      const w = value[slot];
      if (!w || !Number.isFinite(w.usedPercent) || w.usedPercent < 0 || w.usedPercent > 100) return [];
      const minutes = Number.isSafeInteger(w.windowDurationMins) && w.windowDurationMins > 0 ? w.windowDurationMins : null;
      const resetsAt = Number.isSafeInteger(w.resetsAt) && w.resetsAt > 0 && w.resetsAt < 253402300800 ? new Date(w.resetsAt * 1000).toISOString() : null;
      return [{ bucket: id, slot, minutes, usedPercent: w.usedPercent, resetsAt }];
    });
  });
  const blocked = result.ordinaryUsageAllowed === false || snapshot.spendControlReached === true || Boolean(snapshot.rateLimitReachedType) || limits.some(w => w.usedPercent === 100);
  return { status: limits.length ? 'fresh' : 'unknown', observedAt: new Date(now).toISOString(),
    limits, blocked, ordinaryUsageAllowed: typeof result.ordinaryUsageAllowed === 'boolean' ? result.ordinaryUsageAllowed : null,
    resetCredits: Number.isSafeInteger(result.rateLimitResetCredits?.availableCount) && result.rateLimitResetCredits.availableCount >= 0 ? result.rateLimitResetCredits.availableCount : null };
}

// Read-only stdio RPC; Codex owns credentials and refresh. Never log raw messages.
export function readRateLimits(home, { spawnProcess = spawn, timeoutMs = 15000 } = {}) {
  return new Promise((resolve,reject) => {
    const child = spawnProcess('codex',['app-server'],{cwd:home,env:codexEnv(home),stdio:['pipe','pipe','ignore'],shell:false});
    let buffer = '', phase = 'initialize', done = false;
    const finish = (error, value) => {
      if (done) return;
      done = true; clearTimeout(timer);
      child.stdin.destroy(); child.stdout.destroy(); child.kill('SIGTERM');
      if (error) reject(new Error(error)); else resolve(value);
    };
    const timer = setTimeout(() => finish('Usage request timed out'),timeoutMs);
    const send = obj => child.stdin.write(JSON.stringify(obj)+'\n');
    child.on('error',() => finish('Codex app-server unavailable'));
    child.on('exit',() => finish('Codex app-server exited before response'));
    child.stdin.on('error',() => finish('Codex app-server input failed'));
    child.stdout.on('error',() => finish('Codex app-server output failed'));
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk => {
      if (done) return;
      buffer += chunk;
      if (buffer.length > 1024*1024) return finish('Usage response exceeds size limit');
      let i;
      while ((i = buffer.indexOf('\n')) >= 0 && !done) {
        const line = buffer.slice(0,i); buffer = buffer.slice(i+1);
        let msg; try { msg = JSON.parse(line); } catch { continue; }
        if (phase === 'initialize' && msg?.id === 1) {
          if (msg.error || !msg.result) return finish('Codex initialization failed');
          phase = 'read'; send({method:'initialized'}); send({id:2,method:'account/rateLimits/read'});
        } else if (phase === 'read' && msg?.id === 2) {
          if (msg.error || !msg.result) return finish('Usage unavailable for this profile');
          try { finish(null,normalizeUsage(msg.result)); } catch { finish('Unsupported usage response'); }
        }
      }
    });
    send({id:1,method:'initialize',params:{clientInfo:{name:'paperclip_subscription_manager',title:'Paperclip Subscription Manager',version:'0.4.0'}}});
  });
}

export class UsageMonitor {
  constructor(root, { reader = readRateLimits, clock = Date.now, ttlMs = 120000 } = {}) {
    this.root=root; this.reader=reader; this.clock=clock; this.ttlMs=ttlMs;
    this.cache=new Map(); this.pending=new Map();
  }
  async get(id, refresh = false) {
    const home = await checkAccount(this.root,id);
    const prior = this.cache.get(id);
    const now = this.clock();
    if (!refresh) {
      if (!prior) return {status:'unknown',observedAt:null,limits:[],blocked:null};
      return {...prior.value,status:now-prior.at >= this.ttlMs && prior.value.status === 'fresh' ? 'stale' : prior.value.status};
    }
    if (this.pending.has(id)) return this.pending.get(id);
    if (prior && now-prior.at < this.ttlMs) return this.get(id);
    const work = (async () => {
      let value;
      try { value=await this.reader(home); }
      catch { value=prior?.value?.observedAt ? {...prior.value,status:'stale'} : {status:'unknown',observedAt:null,limits:[],blocked:null}; }
      this.cache.set(id,{at:this.clock(),value});
      return value;
    })();
    this.pending.set(id,work);
    try { return await work; } finally { this.pending.delete(id); }
  }
}
