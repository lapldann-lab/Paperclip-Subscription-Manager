import { spawnSync } from 'node:child_process';
import { listProfiles } from './providers.mjs';
import { listBindings } from './bindings.mjs';
export async function doctor(root,{run=spawnSync}={}){
 const commands=['codex','gemini','grok','paperclipai'];
 const tools=commands.map(command=>{
  const result=run(command,['--version'],{stdio:'ignore',timeout:5000,shell:false,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:process.env.HOME??''}});
  return {command,status:result.status===0?'available':'not-confirmed'};
 });
 let profiles=[],bindings=[],storage='ready';
 try{profiles=await listProfiles(root);bindings=await listBindings(root);}catch{storage='invalid';}
 return {platform:process.platform,architecture:process.arch,node:process.version,storage,profiles,bindings:bindings.length,tools,liveIdentityIsolation:'not-verified',paperclipIntegration:'not-verified'};
}
