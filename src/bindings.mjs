import { mkdir, lstat, open, readFile, readdir, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { profileHome, profileConfig, parseProfile } from './providers.mjs';

export function scopeId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value)) throw new Error('Invalid scope ID');
  return value;
}
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function directory(root) {
  const parent=await lstat(root);
  if (!parent.isDirectory() || parent.uid!==process.getuid() || (parent.mode&0o077)!==0) throw new Error('Unsafe data directory');
  const dir=join(root,'bindings');
  try { await mkdir(dir,{mode:0o700}); } catch(e) { if(e.code!=='EEXIST') throw e; }
  const stat=await lstat(dir);
  if (!stat.isDirectory() || stat.uid!==process.getuid() || (stat.mode&0o077)!==0) throw new Error('Unsafe binding directory');
  return dir;
}
async function read(path) {
  try {
    const s=await lstat(path);
    if(!s.isFile() || s.uid!==process.getuid() || (s.mode&0o077)!==0 || s.size>16384) throw new Error('Unsafe binding file');
    return JSON.parse(await readFile(path,'utf8'));
  } catch(e) { if(e.code==='ENOENT') return null; throw e; }
}
async function pin(path, record) {
  // Publish a complete record atomically; concurrent conflicting pins never overwrite.
  const temp=path+'.tmp-'+randomUUID();
  const fd=await open(temp,'wx',0o600);
  try {
    try { await fd.writeFile(JSON.stringify(record)+'\n'); await fd.sync(); } finally { await fd.close(); }
    try { await link(temp,path); }
    catch(e) {
      if(e.code!=='EEXIST')throw e;
      const existing=await read(path);
      if(JSON.stringify(existing)!==JSON.stringify(record))throw new Error('Existing binding conflicts; create a new agent or session instead of switching identity.');
      return existing;
    }
    return record;
  } finally { await unlink(temp); }
}
const key=(dir,type,parts)=>join(dir,type+'-'+digest(parts)+'.json');

export async function bind(root,{company,kind,scope,account}) {
  scopeId(company);scopeId(scope);
  if(!['agent','project'].includes(kind)) throw new Error('Invalid binding kind');
  account=parseProfile(account).ref;
  await profileHome(root,account);
  const dir=await directory(root);
  return pin(key(dir,kind,[company,scope]),{company,kind,scope,account});
}
export async function resolveBinding(root,{company,agent,project}) {
  scopeId(company);scopeId(agent);scopeId(project);
  const dir=await directory(root);
  const a=await read(key(dir,'agent',[company,agent]));
  const p=await read(key(dir,'project',[company,project]));
  if(!a && !p) throw new Error('No authorized binding for agent or project');
  if(a && p && a.account!==p.account) throw new Error('Agent and project bindings conflict');
  // First explicit resolution permanently pins the agent, even if a project supplied the initial binding.
  const account=(a??p).account;
  await profileHome(root,account);
  await bind(root,{company,kind:'agent',scope:agent,account});
  return {company,agent,project,account,...await profileConfig(root,account)};
}
export async function bindSession(root,{company,agent,project,session}) {
  scopeId(session);
  const assignment=await resolveBinding(root,{company,agent,project});
  const dir=await directory(root);
  return pin(key(dir,'session',[session]),{company,agent,project,session,account:assignment.account});
}
export async function listBindings(root) {
  let dir;
  try {dir=await directory(root);} catch(e){if(e.code==='ENOENT')return [];throw e;}
  const result=[];
  for(const name of (await readdir(dir)).sort()){
    if(!/^(agent|project|session)-[a-f0-9]{64}\.json$/.test(name))continue;
    const value=await read(join(dir,name));
    if(value)result.push(value);
  }
  return result;
}
