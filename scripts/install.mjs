#!/usr/bin/env node
import { mkdir,lstat,readFile,writeFile,copyFile,chmod,rename,readdir,unlink,realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join,dirname,basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const source=fileURLToPath(new URL('../',import.meta.url));
const root=join(homedir(),'.local','share','paperclip-subscription-manager');
const releases=join(root,'releases');
const launcher=join(homedir(),'.local','bin','paperclip-subscriptions');
const pointer=join(root,'active.json');
async function secure(path,create=false){
 if(create)try{await mkdir(path,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 const s=await lstat(path);
 if(!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o022)!==0)throw Error('Unsafe install directory: '+path);
}
async function dirs(){
 for(const p of [join(homedir(),'.local'),join(homedir(),'.local','share'),root,releases,dirname(launcher)])await secure(p,true);
}
function releaseId(id){
 if(!/^\d+\.\d+\.\d+-[a-f0-9-]{36}$/.test(id))throw Error('Invalid release ID');
 return id;
}
async function readActive(){
 try{
  const s=await lstat(pointer);
  if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('Unsafe release pointer');
  return releaseId(JSON.parse(await readFile(pointer,'utf8')).release);
 }catch(e){if(e.code==='ENOENT')return null;throw e;}
}
async function atomicActive(id){
 const tmp=join(root,'.active-'+randomUUID());
 await writeFile(tmp,JSON.stringify({release:releaseId(id)})+'\n',{mode:0o600,flag:'wx'});
 await rename(tmp,pointer);
}
const wrapper= '#!/bin/sh\n# paperclip-subscription-manager managed launcher\nexec '+quote(process.execPath)+' '+quote(join(root,'launch.mjs'))+' "$@"\n';
function quote(s){return "'"+s.replaceAll("'","'\\''")+"'";}
const launchSource=`import { readFile,lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const root=fileURLToPath(new URL('./',import.meta.url));
const {release}=JSON.parse(await readFile(join(root,'active.json'),'utf8'));
if(!/^\\d+\\.\\d+\\.\\d+-[a-f0-9-]{36}$/.test(release))throw Error('Invalid release');
const target=join(root,'releases',release,'src','cli.mjs');
const stat=await lstat(target);
if(!stat.isFile()||stat.uid!==process.getuid()||(stat.mode&0o022)!==0)throw Error('Unsafe installed CLI');
const child=spawn(process.execPath,[target,...process.argv.slice(2)],{stdio:'inherit'});
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>child.kill(sig));
child.on('error',()=>{process.exitCode=1;});
child.on('exit',(code,signal)=>{process.exitCode=code??1;});
`;
async function managed(path,content,mode){
 try{
  const s=await lstat(path);
  if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o022)!==0||await readFile(path,'utf8')!==content)throw Error('Refusing to overwrite existing file: '+path);
 }catch(e){if(e.code!=='ENOENT')throw e;await writeFile(path,content,{mode,flag:'wx'});}
}
async function install(){
 const pkg=JSON.parse(await readFile(join(source,'package.json'),'utf8'));
 if(!/^\d+\.\d+\.\d+$/.test(pkg.version))throw Error('Invalid source version');
 const test=spawnSync(process.execPath,['--test'],{cwd:source,stdio:'inherit',timeout:120000});
 if(test.status!==0)throw Error('Tests failed; installation aborted');
 await dirs();
 const previous=await readActive();
 const id=pkg.version+'-'+randomUUID();
 const dest=join(releases,id);await mkdir(dest,{mode:0o700});
 for(const name of ['src','web']){
  const d=join(dest,name);await mkdir(d,{mode:0o700});
  for(const entry of await readdir(join(source,name),{withFileTypes:true})){
   if(!entry.isFile()||!/^[-a-zA-Z0-9_.]+\.(mjs|js|html|css)$/.test(entry.name))continue;
   await copyFile(join(source,name,entry.name),join(d,entry.name));await chmod(join(d,entry.name),0o600);
  }
 }
 for(const name of ['package.json','README.md','LICENSE']){await copyFile(join(source,name),join(dest,name));await chmod(join(dest,name),0o600);}
 await managed(join(root,'launch.mjs'),launchSource,0o600);
 await managed(launcher,wrapper,0o700);
 const check=spawnSync(process.execPath,[join(dest,'src','cli.mjs'),'--help'],{stdio:'ignore',timeout:10000});
 if(check.status!==0)throw Error('Installed CLI smoke test failed');
 await atomicActive(id);
 console.log(JSON.stringify({installed:id,previous,launcher,dataPreserved:true},null,2));
}
async function rollback(id){
 await dirs();releaseId(id);await secure(join(releases,id));
 const check=spawnSync(process.execPath,[join(releases,id,'src','cli.mjs'),'--help'],{stdio:'ignore',timeout:10000});
 if(check.status!==0)throw Error('Rollback release failed smoke test');
 await managed(join(root,'launch.mjs'),launchSource,0o600);await managed(launcher,wrapper,0o700);
 await atomicActive(id);console.log('Active release: '+id);
}
async function uninstall(){
 await dirs();
 try{const s=await lstat(launcher);if(!s.isFile()||s.uid!==process.getuid()||await readFile(launcher,'utf8')!==wrapper)throw Error('Launcher differs; refusing removal');await unlink(launcher);}catch(e){if(e.code!=='ENOENT')throw e;}
 console.log('Launcher removed. Releases, account data and Keychain entries intentionally preserved.');
}
async function main(){
 if(process.platform!=='darwin'||process.getuid()===0)throw Error('Run as an ordinary macOS user, never sudo.');
 if(Number(process.versions.node.split('.')[0])<22)throw Error('Node.js 22+ required');
 const [action='install',id,...rest]=process.argv.slice(2);
 if(rest.length)throw Error('Unexpected arguments');
 if(action==='install'&&!id)return install();
 if(action==='rollback'&&id)return rollback(id);
 if(action==='uninstall'&&!id)return uninstall();
 if(action==='list'&&!id){await dirs();console.log(JSON.stringify({active:await readActive(),releases:(await readdir(releases)).filter(x=>/^\d+\.\d+\.\d+-[a-f0-9-]{36}$/.test(x))},null,2));return;}
 throw Error('Usage: node scripts/install.mjs install|list|rollback <release-id>|uninstall');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
