'use strict';
const token=document.querySelector('meta[name=psm-token]').content;
const message=document.getElementById('message');
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
async function api(path,data){
  const res=await fetch('/api/'+path,{method:data?'POST':'GET',headers:{'X-PSM-Token':token,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
  const result=await res.json();
  if(!res.ok)throw new Error(result.error||'Request failed');
  return result;
}
async function run(button,fn){
  if(button)button.disabled=true;
  message.textContent='Working…';
  try{await fn();message.textContent='Operation completed.';}
  catch(e){message.textContent=e.message;}
  finally{if(button)button.disabled=false;}
}
async function refresh(){
  const state=await api('state');
  const cards=document.getElementById('accounts');cards.replaceChildren();
  if(!state.accounts.length)cards.append(el('p','No profiles yet.'));
  for(const a of state.accounts){
    const card=el('article');
    card.append(el('h3',a.id),el('p',a.provider+' · Configuration: '+a.configuration+' · Usage: '+a.usage.status));
    if(a.usage.observedAt)card.append(el('small','Observed: '+new Date(a.usage.observedAt).toLocaleString()));
    if(a.usage.blocked===true)card.append(el('p','Provider reports a limit or blocked usage. No account switch.'));
    if(a.usage.resetCredits!=null)card.append(el('p','Available reset credits: '+a.usage.resetCredits));
    for(const w of a.usage.limits){
      const label=w.minutes===300?'5-hour':w.minutes===10080?'Weekly':w.minutes?w.minutes+' min':'Unknown window';
      card.append(el('p',w.bucket+' · '+label+' · '+w.usedPercent+'% used'));
      const bar=el('progress');bar.max=100;bar.value=w.usedPercent;bar.setAttribute('aria-label',label+' usage');card.append(bar);
      card.append(el('small','Reset: '+(w.resetsAt?new Date(w.resetsAt).toLocaleString():'Unknown')));
    }
    card.append(el('code','node src/cli.mjs login '+a.id));
    const b=el('button','Refresh usage');b.disabled=a.configuration!=='ready'||a.provider!=='codex';if(a.provider!=='codex')card.append(el('small','Quota monitoring not available through a supported noninteractive endpoint.'));b.addEventListener('click',()=>run(b,async()=>{await api('usage',{id:a.id});await refresh();}));card.append(b);
    cards.append(card);
  }
  const audit=document.getElementById('audit');audit.replaceChildren();for(const event of state.audit||[]){const tr=el('tr');for(const v of [event.at,event.type,event.account,event.outcome])tr.append(el('td',v));audit.append(tr);}
  const table=document.getElementById('bindings');table.replaceChildren();
  for(const b of state.bindings){const tr=el('tr');for(const v of [b.company,b.kind||'session',b.scope||b.session,b.account])tr.append(el('td',v));table.append(tr);}
}
for(const id of ['init','bind','resolve','session']){
  const form=document.getElementById(id);
  form.addEventListener('submit',e=>{e.preventDefault();const button=form.querySelector('button');run(button,async()=>{
    const result=await api(id,Object.fromEntries(new FormData(form)));
    if(id==='resolve')document.getElementById('export').textContent=JSON.stringify({adapterType:result.adapterType,adapterConfig:result.adapterConfig},null,2);
    await refresh();
  });});
}
run(null,refresh);
