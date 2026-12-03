import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { listProfiles,profileHome,usageCapability,parseProfile } from './providers.mjs';
import { audit,recentAudit } from './audit.mjs';
import { listBindings, bind, resolveBinding, bindSession } from './bindings.mjs';
import { UsageMonitor } from './usage.mjs';

const page = await readFile(new URL('../web/index.html',import.meta.url),'utf8');
const script = await readFile(new URL('../web/dashboard.js',import.meta.url),'utf8');
const css = await readFile(new URL('../web/style.css',import.meta.url),'utf8');

async function body(req) {
  let input='';
  for await (const chunk of req) {
    input+=chunk;
    if(input.length>8192)throw new Error('Request too large');
  }
  const value=JSON.parse(input);
  if(!value || typeof value!=='object' || Array.isArray(value))throw new Error('Invalid request');
  return value;
}
export function createDashboard(root,{monitor=new UsageMonitor(root)}={}) {
  const token=randomBytes(32).toString('hex');
  const server=createServer(async(req,res)=>{
    const origin='http://127.0.0.1:'+server.address()?.port;
    const send=(status,value,type='application/json; charset=utf-8')=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'});
      res.end(type.startsWith('application/json')?JSON.stringify(value):value);
    };
    if(req.headers.host!==origin.slice(7))return send(403,{error:'Invalid host'});
    const path=req.url;
    if(req.method==='GET'){
      if(path==='/')return send(200,page.replace('TOKEN_PLACEHOLDER',token),'text/html; charset=utf-8');
      if(path==='/dashboard.js')return send(200,script,'text/javascript; charset=utf-8');
      if(path==='/style.css')return send(200,css,'text/css; charset=utf-8');
    }
    if(req.headers['x-psm-token']!==token || (req.headers.origin && req.headers.origin!==origin) ||
       (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))return send(403,{error:'Local request required'});
    try{
      if(req.method==='GET' && path==='/api/state'){
        const accounts=await listProfiles(root);
        for(const a of accounts)a.usage=a.configuration==='ready'&&usageCapability(a.id)==='app-server'?await monitor.get(parseProfile(a.id).id):{status:'unknown',limits:[]};
        return send(200,{accounts,bindings:await listBindings(root),audit:await recentAudit(root)});
      }
      if(req.method==='POST' && path.startsWith('/api/')){
        if(req.headers.origin!==origin || req.headers['content-type']!=='application/json')return send(403,{error:'Invalid origin or content type'});
        const data=await body(req);
        if(path==='/api/init') {await profileHome(root,data.id,true);await audit(root,'profile-created',data.id);return send(200,{ok:true});}
        if(path==='/api/usage'){await profileHome(root,data.id);const value=usageCapability(data.id)==='app-server'?await monitor.get(parseProfile(data.id).id,true):{status:'unknown',limits:[]};await audit(root,'usage-refresh',data.id,value.status);return send(200,value);}
        if(path==='/api/bind'){const value=await bind(root,data);await audit(root,'assignment-created',value.account);return send(200,value);}
        if(path==='/api/resolve')return send(200,await resolveBinding(root,data));
        if(path==='/api/session'){const value=await bindSession(root,data);await audit(root,'session-pinned',value.account);return send(200,value);}
      }
      return send(404,{error:'Not found'});
    }catch{ return send(400,{error:'Operation failed; check profile, binding conflict or CLI diagnostics locally.'});}
  });
  server.requestTimeout=20000;
  server.headersTimeout=5000;
  server.maxHeadersCount=40;
  return server;
}
export async function serveDashboard(root,port=4319) {
  if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Port must be 1024–65535');
  const server=createDashboard(root);
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  console.log('Dashboard: http://127.0.0.1:'+port);
  return server;
}
