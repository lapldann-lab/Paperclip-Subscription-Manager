import test from 'node:test';
import assert from 'node:assert/strict';
import { loopbackBase,planConfig,inspectAgent } from '../src/paperclip.mjs';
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
