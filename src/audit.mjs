import { mkdir,lstat,writeFile,readdir,readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseProfile } from './providers.mjs';
const types=new Set(['profile-created','login-finished','usage-refresh','assignment-created','session-pinned','paperclip-check','paperclip-applied']);
async function auditDir(root,create=false){
 const p=await lstat(root);
 if(!p.isDirectory()||p.uid!==process.getuid()||(p.mode&0o077)!==0)throw Error('Unsafe root');
 const d=join(root,'audit');
 if(create)try{await mkdir(d,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 const s=await lstat(d);
 if(!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('Unsafe audit directory');
 return d;
}
export async function audit(root,type,ref,outcome='ok'){
 if(!types.has(type)||!['ok','unknown','failed','stale','fresh','review-only'].includes(outcome))throw Error('Invalid audit event');
 const account=parseProfile(ref).ref;
 const at=new Date().toISOString();
 const dir=await auditDir(root,true);
 const event={at,type,account,outcome};
 await writeFile(join(dir,Date.now()+'-'+randomUUID()+'.json'),JSON.stringify(event)+'\n',{mode:0o600,flag:'wx'});
 return event;
}
export async function recentAudit(root){
 let dir;try{dir=await auditDir(root);}catch(e){if(e.code==='ENOENT')return [];throw e;}
 const entries=(await readdir(dir)).filter(n=>/^\d{13}-[a-f0-9-]{36}\.json$/.test(n)).sort().reverse().slice(0,100);
 const out=[];
 for(const n of entries){
  const path=join(dir,n),s=await lstat(path);
  if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>2048)continue;
  const e=JSON.parse(await readFile(path,'utf8'));
  if(types.has(e.type)&&typeof e.at==='string')out.push({at:e.at,type:e.type,account:parseProfile(e.account).ref,outcome:e.outcome});
 }
 return out;
}
