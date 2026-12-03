import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { profileHome,profileConfig,listProfiles,parseProfile,providerLogin,usageCapability } from '../src/providers.mjs';
import { bind,resolveBinding,bindSession } from '../src/bindings.mjs';
import { audit,recentAudit } from '../src/audit.mjs';
async function fixture(t){const root=await mkdtemp(join(tmpdir(),'psm-provider-'));t.after(()=>rm(root,{recursive:true,force:true}));return root;}
test('namespaced providers have distinct homes and fixed adapter types',async t=>{
 const root=await fixture(t);const profiles=['same','gemini:same','grok:same'];
 const homes=await Promise.all(profiles.map(x=>profileHome(root,x,true)));
 assert.equal(new Set(homes).size,3);
 assert.deepEqual((await listProfiles(root)).map(x=>x.id),profiles);
 assert.equal((await profileConfig(root,'gemini:same')).adapterConfig.env.GEMINI_CLI_HOME,homes[1]);
 assert.equal((await profileConfig(root,'grok:same')).adapterType,'grok_local');
 assert.equal(usageCapability('grok:same'),'manual');
 assert.throws(()=>parseProfile('evil:one'));
 assert.throws(()=>parseProfile('gemini:../escape'));
});
test('provider login launches official executable with isolated env and no inherited keys',async t=>{
 const root=await fixture(t);const home=await profileHome(root,'grok:one',true);
 let call;
 const code=await providerLogin(root,'grok:one',{run:(cmd,args,opts)=>{call={cmd,args,opts};return {status:0};}});
 assert.equal(code,0);assert.equal(call.cmd,'grok');assert.deepEqual(call.args,['login','--device-auth']);
 assert.equal(call.opts.env.GROK_HOME,home);assert.equal(call.opts.env.XAI_API_KEY,undefined);assert.equal(call.opts.shell,false);
});
test('cross-provider binding stays pinned and records sanitized audit',async t=>{
 const root=await fixture(t);await profileHome(root,'gemini:one',true);await profileHome(root,'grok:one',true);
 const scope={company:'c',agent:'a',project:'p'};
 await bind(root,{company:'c',kind:'agent',scope:'a',account:'gemini:one'});
 assert.equal((await resolveBinding(root,scope)).adapterType,'gemini_local');
 await bindSession(root,{...scope,session:'s'});
 await assert.rejects(bind(root,{company:'c',kind:'agent',scope:'a',account:'grok:one'}));
 await audit(root,'assignment-created','gemini:one');
 const events=await recentAudit(root);assert.equal(events[0].account,'gemini:one');assert.deepEqual(Object.keys(events[0]).sort(),['account','at','outcome','type']);
 await assert.rejects(audit(root,'raw-prompt','gemini:one'));
});
