import { scopeId,resolveBinding } from './bindings.mjs';
import { profileConfig } from './providers.mjs';

export function loopbackBase(value='http://127.0.0.1:3100'){
 const url=new URL(value);
 if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Only explicit loopback HTTP Paperclip is supported');
 return url.origin;
}
export function planConfig(current,company,agent,desired){
 if(current?.id!==agent||current.companyId!==company)throw Error('Agent/company mismatch');
 if(current.adapterType!==desired.adapterType)throw Error('Adapter mismatch; do not migrate existing agents automatically');
 if(current.status!=='paused')throw Error('Pause a dedicated test agent before applying profile changes');
 if(!/^[a-f0-9]{64}$/.test(current.configurationRevision??''))throw Error('Configuration revision required');
 const existing=current.adapterConfig??{};
 if(existing.aiConnection||existing.aiConnectionId||current.runtimeConfig?.aiConnection||current.aiConnection)throw Error('Existing AI connection must be reviewed manually');
 // Only an unbound agent or an identical home is eligible; do not change existing session identities.
 for(const key of ['CODEX_HOME','CODEX_SQLITE_HOME','GEMINI_CLI_HOME','GROK_HOME']){
  if(existing.env?.[key]&&existing.env[key]!==desired.adapterConfig.env[key])throw Error('Existing profile differs');
 }
 const conflicting=['OPENAI_API_KEY','CODEX_API_KEY','OPENAI_BASE_URL','OPENAI_API_BASE','GEMINI_API_KEY','GOOGLE_API_KEY','GOOGLE_APPLICATION_CREDENTIALS','GOOGLE_GENAI_USE_VERTEXAI','GOOGLE_GENAI_USE_GCA','XAI_API_KEY','GROK_XAI_API_BASE_URL','GROK_MODELS_BASE_URL'];
 for(const key of conflicting)if(existing.env?.[key])throw Error('Existing credential or provider override requires manual review');
 if(existing.extraArgs?.length||existing.command||existing.commandPath)throw Error('Custom command/arguments require manual review');
 const env={...existing.env,...desired.adapterConfig.env};
 return {expectedConfigurationRevision:current.configurationRevision,adapterConfig:{...desired.adapterConfig,env}};
}
export async function inspectAgent({base,token,company,agent,fetcher=fetch}){
 scopeId(company);scopeId(agent);
 const origin=loopbackBase(base);
 const response=await fetcher(origin+'/api/agents/'+encodeURIComponent(agent)+'/configuration',{headers:token?{Authorization:'Bearer '+token}:{},redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Paperclip configuration read failed: '+response.status);
 const current=await response.json();
 if(current?.id!==agent||current.companyId!==company)throw Error('Unexpected configuration response or company mismatch');
 return current;
}
export async function checkPaperclip(root,scope,opts={}){
 const assignment=await resolveBinding(root,scope);
 const desired=await profileConfig(root,assignment.account);
 const current=await inspectAgent({...opts,...scope});
 const patch=planConfig(current,scope.company,scope.agent,desired);
 // No API write: return a redacted preview, not existing configuration or secrets.
 return {agent:scope.agent,company:scope.company,account:assignment.account,adapterType:desired.adapterType,revision:patch.expectedConfigurationRevision,changes:desired.adapterConfig,mode:'review-only'};
}
