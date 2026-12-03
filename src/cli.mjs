#!/usr/bin/env node
import { defaultRoot, initAccount, listAccounts, authCommand, paperclipEnv } from './accounts.mjs';
import { UsageMonitor } from './usage.mjs';
import { bind, resolveBinding, bindSession, listBindings } from './bindings.mjs';
import { serveDashboard } from './dashboard.mjs';

const help = `Usage:
  paperclip-subscriptions init|login|status|logout|env|usage <account-id>
  paperclip-subscriptions list|bindings
  paperclip-subscriptions bind <company> <agent|project> <scope> <account>
  paperclip-subscriptions resolve <company> <agent> <project>
  paperclip-subscriptions session <company> <agent> <project> <session>
  paperclip-subscriptions dashboard [port]
`;
const output = obj => console.log(JSON.stringify(obj,null,2));
async function main() {
  const [action, ...args] = process.argv.slice(2);
  if (!action || action === '--help') { process.stdout.write(help); return; }
  if (process.platform !== 'darwin') throw new Error('This MVP targets macOS only.');
  const counts={init:1,login:1,status:1,logout:1,env:1,usage:1,list:0,bindings:0,bind:4,resolve:3,session:4};
  if(action==='dashboard'){if(args.length>1)throw new Error(help.trim());await serveDashboard(defaultRoot(),args.length?Number(args[0]):4319);return;}
  if(!Object.hasOwn(counts,action)||args.length!==counts[action])throw new Error(help.trim());
  const root=defaultRoot(), [id,b,c,d]=args;
  switch (action) {
    case 'init': console.log(await initAccount(root,id)); break;
    case 'list': output(await listAccounts(root)); break;
    case 'env': output(await paperclipEnv(root,id)); break;
    case 'usage': output(await new UsageMonitor(root).get(id,true)); break;
    case 'bindings': output(await listBindings(root)); break;
    case 'bind': output(await bind(root,{company:id,kind:b,scope:c,account:d})); break;
    case 'resolve': output(await resolveBinding(root,{company:id,agent:b,project:c})); break;
    case 'session': output(await bindSession(root,{company:id,agent:b,project:c,session:d})); break;
    case 'login': case 'logout': case 'status': {
      if(action!=='status' && (await listBindings(root)).some(x=>x.account===id))throw new Error('Profile is bound. For identity changes use a new profile and new agent/session.');
      const code=await authCommand(root,id,action);
      if(action==='status')output({id,authentication:code===0?'reported_authenticated':'not_confirmed'});
      process.exitCode=code===0?0:1;break;
    }
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
