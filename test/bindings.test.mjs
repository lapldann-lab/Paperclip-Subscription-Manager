import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initAccount } from '../src/accounts.mjs';
import { bind,resolveBinding,bindSession,listBindings,scopeId } from '../src/bindings.mjs';
async function fixture(t){const root=await mkdtemp(join(tmpdir(),'psm-bind-'));t.after(()=>rm(root,{recursive:true,force:true}));await initAccount(root,'one');await initAccount(root,'two');return root;}
const scope={company:'company-1',agent:'agent-1',project:'project-1'};
test('project assignment pins agent and yields external adapter config',async t=>{
 const root=await fixture(t);await bind(root,{company:scope.company,kind:'project',scope:scope.project,account:'one'});
 const a=await resolveBinding(root,scope);
 assert.equal(a.account,'one');assert.match(a.adapterConfig.env.CODEX_HOME,/accounts\/one\/codex-home$/);assert.equal(a.adapterConfig.env.OPENAI_API_KEY,'');
 assert.equal((await listBindings(root)).length,2);
});
test('no binding and conflicting assignments fail closed',async t=>{
 const root=await fixture(t);await assert.rejects(resolveBinding(root,scope),/No authorized/);
 await bind(root,{company:scope.company,kind:'project',scope:scope.project,account:'one'});
 await bind(root,{company:scope.company,kind:'agent',scope:scope.agent,account:'two'});
 await assert.rejects(resolveBinding(root,scope),/conflict/);
 await assert.rejects(bind(root,{company:scope.company,kind:'agent',scope:scope.agent,account:'one'}),/conflicts/);
});
test('session cannot be rebound across accounts',async t=>{
 const root=await fixture(t);await bind(root,{company:scope.company,kind:'agent',scope:scope.agent,account:'one'});
 await bindSession(root,{...scope,session:'session-1'});
 await bind(root,{company:scope.company,kind:'agent',scope:'agent-2',account:'two'});
 await assert.rejects(bindSession(root,{...scope,agent:'agent-2',session:'session-1'}),/conflicts/);
 assert.throws(()=>scopeId('../escape'));
});
