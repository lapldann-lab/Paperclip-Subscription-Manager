#!/usr/bin/env node
import { defaultRoot, initAccount, listAccounts, authCommand, paperclipEnv } from './accounts.mjs';
const help = 'Usage: paperclip-subscriptions init|login|status|logout|env <account-id> | list\n';
async function main() {
  const [action, id, ...extra] = process.argv.slice(2);
  if (!action || action === '--help') { process.stdout.write(help); return; }
  if (process.platform !== 'darwin') throw new Error('This MVP targets macOS only.');
  if (extra.length || (action === 'list' ? id !== undefined : !id)) throw new Error(help.trim());
  const root = defaultRoot();
  switch (action) {
    case 'init': console.log(await initAccount(root,id)); break;
    case 'list': console.log(JSON.stringify(await listAccounts(root),null,2)); break;
    case 'env': console.log(JSON.stringify(await paperclipEnv(root,id),null,2)); break;
    case 'login': case 'logout': case 'status': {
      const code = await authCommand(root,id,action);
      if (action === 'status') console.log(JSON.stringify({id,authentication:code===0?'reported_authenticated':'not_confirmed',usage:'unknown'}));
      process.exitCode = code === 0 ? 0 : 1;
      break;
    }
    default: throw new Error(help.trim());
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
