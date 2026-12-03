import test from 'node:test';
import assert from 'node:assert/strict';
import { loopbackBase,planConfig,inspectAgent,applyPaperclip } from '../src/paperclip.mjs';
const desired={adapterType:'codex_local',adapterConfig:{engine:'cli',env:{CODEX_HOME:'/home/profile',OPENAI_API_KEY:''}}};
const current={id:'a',companyId:'c',adapterType:'codex_local',status:'paused',configurationRevision:'a'.repeat(64),adapterConfig:{env:{CUSTOM:'keep'},model:'model'}};
test('revision guarded plan preserves unrelated environment and rejects identity changes',()=>{
 const plan=planConfig(current,'c','a',desired);
 assert.equal(plan.expectedConfigurationRevision,'a'.repeat(64));assert.equal(plan.adapterConfig.env.CUSTOM,'keep');
 assert.throws(()=>planConfig({...current,status:'running'},'c','a',desired));
 assert.throws(()=>planConfig({...current,adapterConfig:{env:{CODEX_HOME:'/other'}}},'c','a',desired));
 assert.throws(()=>planConfig({...current,adapterConfig:{env:{OPENAI_API_KEY:'***REDACTED***'}}},'c','a',desired));
 assert.throws(()=>planConfig({...current,configurationRevision:null},'c','a',desired));
});
test('Paperclip reads only loopback, refuses redirects and verifies company',async()=>{
 assert.throws(()=>loopbackBase('https://example.com'));
 assert.throws(()=>loopbackBase('http://127.0.0.1:3100@evil.example'));
 let called;
 const value=await inspectAgent({company:'c',agent:'a',token:'fake',fetcher:async(url,opts)=>{called={url,opts};return {ok:true,json:async()=>current};}});
 assert.equal(value.id,'a');assert.equal(called.opts.redirect,'error');assert.equal(called.url,'http://127.0.0.1:3100/api/agents/a/configuration');
 await assert.rejects(inspectAgent({company:'different',agent:'a',fetcher:async()=>({ok:true,json:async()=>current})}));
});

test('apply requires explicit reviewed revision and never retries a conflict',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {initAccount}=await import('../src/accounts.mjs');const {bind}=await import('../src/bindings.mjs');
 const root=await mkdtemp(join(tmpdir(),'psm-apply-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await initAccount(root,'one');await bind(root,{company:'c',kind:'agent',scope:'a',account:'one'});
 const scope={company:'c',agent:'a',project:'p'};
 const calls=[];
 const fetcher=async(url,opts)=>{calls.push(opts.method??'GET');if(opts.method==='PATCH')return {ok:false,status:409};return {ok:true,json:async()=>current};};
 await assert.rejects(applyPaperclip(root,scope,{fetcher}));
 assert.deepEqual(calls,[]);
 await assert.rejects(applyPaperclip(root,scope,{fetcher,confirmedNewAgent:true,revision:'b'.repeat(64)}),/stale/);
 assert.deepEqual(calls,['GET']);calls.length=0;
 await assert.rejects(applyPaperclip(root,scope,{fetcher,confirmedNewAgent:true,revision:'a'.repeat(64)}),/409/);
 assert.deepEqual(calls,['GET','PATCH']);
});
