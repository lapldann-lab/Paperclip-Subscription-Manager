import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { initAccount } from '../src/accounts.mjs';
import { normalizeUsage, UsageMonitor, readRateLimits } from '../src/usage.mjs';
const result={rateLimits:{primary:{usedPercent:42,windowDurationMins:10080,resetsAt:1900000000},secondary:null},rateLimitResetCredits:{availableCount:2}};
test('weekly-only primary is not mislabeled as five-hour',()=>{
 const u=normalizeUsage(result,0);
 assert.equal(u.status,'fresh');assert.equal(u.limits.length,1);assert.equal(u.limits[0].minutes,10080);assert.equal(u.resetCredits,2);
});
test('unknown or invalid windows are not fabricated',()=>{
 assert.equal(normalizeUsage({rateLimits:{primary:{usedPercent:101}}}).status,'unknown');
 assert.equal(normalizeUsage({rateLimits:{},ordinaryUsageAllowed:false}).blocked,true);
 assert.throws(()=>normalizeUsage({}));
});
test('multi-bucket data and explicit limit states',()=>{
 const u=normalizeUsage({rateLimits:{rateLimitReachedType:'limit'},rateLimitsByLimitId:{codex:{primary:{usedPercent:10,windowDurationMins:300}},other:{secondary:{usedPercent:100,windowDurationMins:10080}}}});
 assert.equal(u.limits.length,2);assert.equal(u.blocked,true);
});
test('RPC reads only usage after successful handshake',async()=>{
 const requests=[];
 const child=new EventEmitter();
 child.stdout=new PassThrough();
 child.kill=()=>true;
 child.stdin=new Writable({write(chunk,enc,cb){
   const msg=JSON.parse(chunk.toString());requests.push(msg.method);
   if(msg.id===1)queueMicrotask(()=>child.stdout.write(JSON.stringify({id:1,result:{}})+'\n'));
   if(msg.id===2)queueMicrotask(()=>child.stdout.write(JSON.stringify({id:2,result})+'\n'));
   cb();
 }});
 const u=await readRateLimits('/tmp',{spawnProcess:()=>child,timeoutMs:1000});
 assert.deepEqual(requests,['initialize','initialized','account/rateLimits/read']);
 assert.equal(u.limits[0].usedPercent,42);
});
test('cache coalesces, expires and marks errors stale',async t=>{
 const root=await mkdtemp(join(tmpdir(),'psm-usage-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await initAccount(root,'one');let now=0,calls=0;
 const monitor=new UsageMonitor(root,{clock:()=>now,ttlMs:100,reader:async()=>{if(++calls>1)throw Error('offline');return normalizeUsage(result,now);}});
 assert.equal((await monitor.get('one')).status,'unknown');
 await Promise.all([monitor.get('one',true),monitor.get('one',true)]);
 assert.equal(calls,1);
 now=101;assert.equal((await monitor.get('one')).status,'stale');
 assert.equal((await monitor.get('one',true)).status,'stale');assert.equal(calls,2);
});
