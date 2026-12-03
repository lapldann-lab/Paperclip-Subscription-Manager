#!/usr/bin/env node
import { defaultRoot,authCommand } from './accounts.mjs';
import { UsageMonitor } from './usage.mjs';
import { bind,resolveBinding,bindSession,listBindings } from './bindings.mjs';
import { serveDashboard } from './dashboard.mjs';
import { profileHome,profileConfig,listProfiles,parseProfile,providerLogin,usageCapability } from './providers.mjs';
import { audit,recentAudit } from './audit.mjs';
import { checkPaperclip,applyPaperclip } from './paperclip.mjs';
import { doctor } from './doctor.mjs';
const help=`Usage:
  paperclip-subscriptions init|login|status|logout|env|usage <profile>
  paperclip-subscriptions list|bindings|audit|doctor
  paperclip-subscriptions bind <company> <agent|project> <scope> <profile>
  paperclip-subscriptions resolve <company> <agent> <project>
  paperclip-subscriptions session <company> <agent> <project> <session>
  paperclip-subscriptions paperclip-check <company> <agent> <project>
  paperclip-subscriptions paperclip-apply <company> <agent> <project> <revision> --confirm-new-agent
  paperclip-subscriptions dashboard [port]
Profiles: business-01 (Codex), gemini:research-01, grok:research-02.
`;
const output=obj=>console.log(JSON.stringify(obj,null,2));
async function main(){
 const [action,...args]=process.argv.slice(2);
 if(!action||action==='--help'){process.stdout.write(help);return;}
 if(process.platform!=='darwin')throw Error('macOS required for operational commands.');
 const counts={init:1,login:1,status:1,logout:1,env:1,usage:1,list:0,bindings:0,audit:0,doctor:0,bind:4,resolve:3,session:4,'paperclip-check':3,'paperclip-apply':5};
 const root=defaultRoot(),[id,b,c,d]=args;
 if(action==='dashboard'){if(args.length>1)throw Error(help.trim());await serveDashboard(root,args.length?Number(args[0]):4319);return;}
 if(!Object.hasOwn(counts,action)||args.length!==counts[action])throw Error(help.trim());
 switch(action){
  case 'init':{const home=await profileHome(root,id,true);await audit(root,'profile-created',id);output({profile:parseProfile(id).ref,home});break;}
  case 'list':output(await listProfiles(root));break;
  case 'env':output(await profileConfig(root,id));break;
  case 'usage':{await profileHome(root,id);const value=usageCapability(id)==='app-server'?await new UsageMonitor(root).get(parseProfile(id).id,true):{status:'unknown',limits:[],reason:'No supported noninteractive quota endpoint implemented'};await audit(root,'usage-refresh',id,value.status);output(value);break;}
  case 'bindings':output(await listBindings(root));break;
  case 'audit':output(await recentAudit(root));break;
  case 'doctor':output(await doctor(root));break;
  case 'bind':{const result=await bind(root,{company:id,kind:b,scope:c,account:d});await audit(root,'assignment-created',result.account);output(result);break;}
  case 'resolve':output(await resolveBinding(root,{company:id,agent:b,project:c}));break;
  case 'session':{const result=await bindSession(root,{company:id,agent:b,project:c,session:d});await audit(root,'session-pinned',result.account);output(result);break;}
  case 'paperclip-apply':{
   if(args[4]!=='--confirm-new-agent')throw Error('Explicit new paused agent confirmation required');
   const result=await applyPaperclip(root,{company:id,agent:b,project:c},{revision:d,confirmedNewAgent:true,base:process.env.PSM_PAPERCLIP_URL,token:process.env.PSM_PAPERCLIP_TOKEN});
   await audit(root,'paperclip-applied',result.account);output(result);break;
  }
  case 'paperclip-check':{const result=await checkPaperclip(root,{company:id,agent:b,project:c},{base:process.env.PSM_PAPERCLIP_URL,token:process.env.PSM_PAPERCLIP_TOKEN});await audit(root,'paperclip-check',result.account,'review-only');output(result);break;}
  case 'login':case 'logout':case 'status':{
   const p=parseProfile(id);await profileHome(root,id);
   if(action!=='status'&&(await listBindings(root)).some(x=>x.account===p.ref))throw Error('Profile is bound. For identity changes use a new profile and new agent/session.');
   if(p.provider!=='codex'&&action!=='login'){output({id:p.ref,authentication:'unknown',reason:'Use the official provider CLI in its isolated home; status/logout are not managed here.'});break;}
   const code=action==='login'?await providerLogin(root,id):await authCommand(root,p.id,action);
   if(action==='status')output({id:p.ref,authentication:code===0?'reported_authenticated':'not_confirmed'});
   if(action==='login')await audit(root,'login-finished',p.ref,code===0?'ok':'failed');
   process.exitCode=code===0?0:1;break;
  }
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
