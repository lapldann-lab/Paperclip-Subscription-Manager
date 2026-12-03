import { mkdir,lstat,readdir } from 'node:fs/promises';
import { join,isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';
import { validateId,checkAccount,initAccount,listAccounts,paperclipEnv,codexEnv,authCommand } from './accounts.mjs';

export const providers=Object.freeze({
 codex:{binary:'codex',adapter:'codex_local',usage:'app-server'},
 gemini:{binary:'gemini',adapter:'gemini_local',usage:'manual'},
 grok:{binary:'grok',adapter:'grok_local',usage:'manual'}
});
export function parseProfile(ref){
 if(typeof ref!=='string')throw Error('Invalid profile');
 const parts=ref.split(':');
 if(parts.length>2)throw Error('Invalid profile');
 const [provider,id]=parts.length===1?['codex',parts[0]]:parts;
 if(!Object.hasOwn(providers,provider))throw Error('Unknown provider');
 validateId(id);return {provider,id,ref:provider==='codex'?id:provider+':'+id};
}
async function dir(path,create){
 if(create)try{await mkdir(path,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 const s=await lstat(path);
 if(!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('Unsafe profile directory');
}
export async function profileHome(root,ref,create=false){
 const p=parseProfile(ref);
 if(!isAbsolute(root))throw Error('Absolute root required');
 if(p.provider==='codex')return create?initAccount(root,p.id):checkAccount(root,p.id);
 let path=root;await dir(path,create);
 for(const part of ['providers',p.provider,p.id]){path=join(path,part);await dir(path,create);}
 return path;
}
export async function listProfiles(root){
 const out=(await listAccounts(root)).map(x=>({...x,provider:'codex'}));
 for(const provider of ['gemini','grok']){
  let entries;try{await dir(root,false);await dir(join(root,'providers'),false);await dir(join(root,'providers',provider),false);entries=await readdir(join(root,'providers',provider),{withFileTypes:true});}
  catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const entry of entries){
   if(!entry.isDirectory())continue;
   try{validateId(entry.name);}catch{continue;}
   const id=provider+':'+entry.name;
   let configuration='ready';try{await profileHome(root,id);}catch{configuration='invalid';}
   out.push({id,provider,configuration});
  }
 }
 return out;
}
export async function profileConfig(root,ref){
 const p=parseProfile(ref),home=await profileHome(root,ref);
 const adapterConfig=p.provider==='codex'?{engine:'cli',env:{...await paperclipEnv(root,p.id),OPENAI_API_KEY:'',CODEX_API_KEY:''},dangerouslyBypassApprovalsAndSandbox:false}:
 p.provider==='gemini'?{env:{GEMINI_CLI_HOME:home,GEMINI_API_KEY:'',GOOGLE_API_KEY:'',GOOGLE_APPLICATION_CREDENTIALS:'',GOOGLE_GENAI_USE_VERTEXAI:'',GOOGLE_GENAI_USE_GCA:''},sandbox:true,yolo:false,approvalMode:'default'}:
 {env:{GROK_HOME:home,XAI_API_KEY:''}};
 return {provider:p.provider,adapterType:providers[p.provider].adapter,adapterConfig};
}
export async function providerLogin(root,ref,{run=spawnSync}={}){
 const p=parseProfile(ref);
 if(p.provider==='codex')return authCommand(root,p.id,'login');
 const home=await profileHome(root,ref);
 const env=codexEnv(home);delete env.CODEX_HOME;delete env.CODEX_SQLITE_HOME;
 if(p.provider==='gemini')env.GEMINI_CLI_HOME=home;else env.GROK_HOME=home;
 // Interactive official login only, no prompts, token parsing or credential copying.
 const result=run(providers[p.provider].binary,p.provider==='grok'?['login','--device-auth']:[],{cwd:home,env,shell:false,stdio:'inherit'});
 if(result.error||result.signal||result.status===null)throw Error('Provider CLI failed');
 return result.status;
}
export function usageCapability(ref){
 const {provider}=parseProfile(ref);
 return providers[provider].usage;
}
