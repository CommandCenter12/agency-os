/* ---------- helpers ---------- */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)], H=escHtml;
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const round2=n=>Math.round((+n||0)*100)/100;
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const isoDay=(off=0)=>{const d=new Date();d.setDate(d.getDate()+off);return ymd(d)};
const addMonths=(iso,n)=>{const[y,m,d]=iso.split('-').map(Number);const last=new Date(y,m-1+n+1,0).getDate();return ymd(new Date(y,m-1+n,Math.min(d,last)))};
const usd=n=>(n<0?'-':'')+'$'+Math.abs(+n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const nice=iso=>iso?new Date(iso+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'2-digit'}):'';
const slug=s=>String(s).toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const estFee=(a,s=S.settings)=>a>0?round2(a*s.feePct/100+(+s.feeFixed||0)):0;
const link=u=>/^https?:\/\//i.test(u||'')?u:'';
const domainName=s=>String(s||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/.*$/,'');
const e164=p=>{const d=String(p||'').replace(/\D/g,'');return String(p).trim().startsWith('+')?d:d.length===10?'1'+d:d};

const STAGES=['Lead','Built (Free Preview)','Sent','Replied','Meeting Booked','$200 Paid (PayPal)','.com Bought & Live','Settled in Bank','Moved to Robinhood','Active $50/mo MRR'];
const NEXT=['Research','Open outreach','Mark replied','Book meeting','Mark paid','Buy & connect .com','Mark settled','Move to Robinhood','Start monthly'];
const REG={Cloudflare:{cost:11.17,url:()=>'https://dash.cloudflare.com/?to=/:account/domains/register'},Porkbun:{cost:11.81,url:d=>'https://porkbun.com/checkout/search?q='+encodeURIComponent(d)}};
const blankResearch=()=>({site:'',siteUrl:'',google:false,listing:false,override:false,overrideNote:'',services:'',themes:'',noReviews:false,hours:'',noHours:false,phoneOk:false,accent:'',rating:'',count:'',years:'',yearsSrc:'',cred:'',credSrc:'',warranty:'',warrantySrc:'',honest:false,doneAt:''});
const blankLead=()=>({id:uid(),name:'',trade:'roofing',city:'',hoods:'',address:'',phone:'',email:'',stage:0,source:'manual',demo:false,fee:200,retainer:50,payments:[],previewUrl:'',domain:'',registrar:'Cloudflare',domainCost:11.17,domainDate:'',domainYears:1,renewal:'',nextBill:'',follow:'',notes:'',dnc:false,canceled:false,channel:'sms',msg:'',variant:0,sentAt:'',site:null,skip:false,research:blankResearch()});

/* ---------- state ---------- */
const KEY='lwaos.v1', DEF={me:'',googleKey:'',webhook:'',secret:'',paypal:'',feePct:2.99,feeFixed:.49,ws:'',tick:30,backedUp:false};
let S={leads:[],settings:{...DEF}}, undo=null, raw=null, synced=new Date();
const fill=l=>({...blankLead(),...l,research:{...blankResearch(),...l.research}});
/* reads whatever is saved now; true when another tab changed it */
function pull(){let r;try{r=localStorage.getItem(KEY)}catch(e){return false}if(!r||r===raw)return false;try{const j=JSON.parse(r);if(!Array.isArray(j.leads))return false;S={leads:j.leads.map(fill),settings:{...DEF,...j.settings}};raw=r;return true}catch(e){return false}}
if(!pull())S.leads=demoLeads();
if(!S.settings.ws)S.settings.ws=S.leads.some(l=>!l.demo)?'real':'demo';
const isDemo=()=>S.settings.ws==='demo', mine=()=>S.leads.filter(l=>!!l.demo===isDemo());
const save=()=>{try{raw=JSON.stringify(S);localStorage.setItem(KEY,raw)}catch(e){toast('Could not save. Browser storage is full or blocked.',0,1)}};
function commit(msg,fn){const before=JSON.stringify(S.leads);fn();save();render();undo=before;if(msg)toast(msg,1)}
let tt;function toast(m,canUndo,bad){const t=$('#toast');t.className=bad?'bad':'';t.innerHTML=`<span>${H(m)}</span>${canUndo?'<button data-act="undo">Undo</button>':''}`;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,canUndo?8000:5000)}
const L=id=>S.leads.find(l=>l.id===id);
let tab='overview',stageF=null,q='',genId=null,resId=null,dev='desktop',find={trade:'roofing',city:'Austin, TX',radius:10,none:true,res:null,token:'',busy:false,demo:false};

/* ---------- money ---------- */
const net=p=>round2(p.amount-p.fee), initial=l=>l.payments.find(p=>p.type==='initial');
const active=l=>l.stage===9&&!l.canceled, bought=l=>!!l.domainDate;
function totals(){
  const t={gross:0,fees:0,paypal:0,bank:0,rh:0,dom:0,mrr:0,act:0,builds:0,live:0};
  for(const l of mine()){for(const p of l.payments){t.gross+=p.amount;t.fees+=p.fee;if(p.settled)t.bank+=net(p)-p.moved;else t.paypal+=net(p);t.rh+=p.moved}
    if(bought(l)){t.dom+=l.domainCost*l.domainYears;t.live++}if(active(l)){t.mrr+=+l.retainer;t.act++}if(l.stage>=1&&l.stage<=6&&!l.dnc&&!l.canceled)t.builds++}
  t.profit=t.gross-t.fees-t.dom;return t;
}
function payState(l){const p=initial(l);if(!p)return['Not paid',''];if(l.canceled)return['Canceled','r'];if(active(l)&&l.nextBill&&l.nextBill<=isoDay())return['Monthly due','w'];if(p.moved>0)return['Moved','g'];if(p.settled)return['In bank','k'];return['In PayPal','w']}
/* keeps the stage in step with the money once the .com is live */
function roll(l){const p=initial(l);if(!p)return;if(l.stage===6&&p.settled)l.stage=7;if(l.stage===7&&p.moved>0)l.stage=8}

/* ---------- dialog ---------- */
function ask({title,text='',fields=[],ok='Save',wide,danger,extra='',onOk}){
  const d=$('#dlg');d.className=wide?'wide':'';
  d.innerHTML=`<form method="dialog" novalidate><h2 id="dt">${H(title)}</h2><p>${H(text)}</p><div class="grid">${fields.map(field).join('')}</div>${extra}<p class="note" id="derr" role="alert" hidden style="margin-top:16px"></p><div class="foot"><button type="button" class="b line" data-x>Cancel</button><button class="b ${danger?'red':'go'}">${H(ok)}</button></div></form>`;
  d.setAttribute('aria-labelledby','dt');$('[data-x]',d).onclick=()=>d.close();
  $('form',d).onsubmit=e=>{e.preventDefault();const v={};for(const f of fields){if(f.h)continue;const el=$('#d-'+f.k,d);v[f.k]=f.type==='checkbox'?el.checked:f.type==='number'?round2(el.value):el.value.trim();
      const bad=f.req&&!v[f.k]?`${f.label} is required.`:f.type==='number'&&(el.value===''||v[f.k]<0)&&!el.disabled?`${f.label} must be 0 or more.`:'';if(bad){err(bad);el.focus();return}}
    const m=onOk(v);if(m){err(m);return}d.close()};
  const err=m=>{const x=$('#derr',d);x.textContent=m;x.hidden=false};
  d.showModal();return d;
}
function field(f){if(f.h)return`<h3>${H(f.h)}</h3>`;const id='d-'+f.k,a=`id="${id}" ${f.dis?'disabled':''}`,v=f.v??'';
  if(f.type==='checkbox')return`<div class="ck ${f.c||'c12'}"><input type="checkbox" ${a} ${v?'checked':''}><label for="${id}">${H(f.label)}</label></div>`;
  const inp=f.type==='select'?`<select ${a}>${f.opts.map(o=>`<option value="${H(o[0])}" ${String(o[0])===String(v)?'selected':''}>${H(o[1])}</option>`).join('')}</select>`:f.type==='area'?`<textarea ${a}>${H(v)}</textarea>`:`<input type="${f.type||'text'}" ${a} value="${H(v)}" ${f.type==='number'?'step="0.01" min="0"':''} placeholder="${H(f.ph||'')}">`;
  return`<div class="f ${f.c||'c12'}"><label for="${id}">${H(f.label)}</label>${inp}${f.hint?`<small>${H(f.hint)}</small>`:''}</div>`}

/* ---------- stage actions ---------- */
function advance(l){
  const s=l.stage;
  if(s===0)return canBuild(l)?build(l):openResearch(l); if(s===1){tab='outreach';return render()}
  if(s===2||s===3)return commit(`${l.name}: ${STAGES[s+1]}`,()=>l.stage++);
  if(s===4)return markPaid(l); if(s===5)return buyDomain(l); if(s===6)return settle(l,initial(l)); if(s===7)return move(l,initial(l)); if(s===8)return startMonthly(l);
}
/* ---------- research gate: nothing gets built until every item passes ---------- */
const SITE={'':['Not checked yet',''],none:['No Website - Eligible','y'],social:['Social page only - Eligible','y'],has:['Has Site - Audit/Skip','n']};
function checks(l){const r=l.research,ph=e164(l.phone).length>=11,src=[['years','yearsSrc'],['cred','credSrc'],['warranty','warrantySrc']].filter(([a,b])=>r[a].trim()&&!r[b].trim());
  return[['Searched Google for the name and city',r.google],['Opened their Google listing',r.listing],
    [r.site==='has'?'Has a site: confirm a redesign pitch and say why':'Website result picked',r.site==='has'?r.override&&r.overrideNote.trim().length>=15&&!!link(r.siteUrl):!!r.site],
    ['At least 2 real services',lines(r.services).length>=2],['At least 1 neighborhood or area',!!l.hoods.trim()],['At least 2 review themes, or no reviews',r.noReviews||lines(r.themes).length>=2],
    ['Phone checked',ph&&r.phoneOk],['Hours added, or not listed',r.noHours||!!r.hours.trim()],['Every fact has a source',!src.length&&r.honest]]}
const canBuild=l=>!l.skip&&!l.dnc&&checks(l).every(c=>c[1]);
function openResearch(l){resId=l.id;tab='research';render()}
function build(l){if(l.stage===0&&!canBuild(l)){openResearch(l);return toast('Finish the research first.',0,1)}commit(null,()=>{if(l.stage===0){l.stage=1;l.research.doneAt=isoDay()}l.site=l.site||{}});genId=l.id;tab='generator';render();toast(`${l.name}: site generated`)}
function markPaid(l){ask({title:'Mark setup payment as paid',text:`${l.name}. Only do this once the money shows in PayPal.`,ok:'Mark paid',fields:[{k:'amount',label:'Amount received',type:'number',v:l.fee,c:'c6'},{k:'date',label:'Date paid',type:'date',v:isoDay(),req:1,c:'c6'},{k:'fee',label:'PayPal fee',type:'number',v:estFee(l.fee),hint:'Estimated from Settings. Copy the real fee from PayPal.'}],
  onOk:v=>{if(v.amount<=0)return'Amount must be more than 0.';if(v.fee>v.amount)return'The fee cannot be bigger than the payment.';commit(`${l.name}: ${usd(v.amount)} paid`,()=>{l.fee=v.amount;l.payments.push({id:uid(),type:'initial',amount:v.amount,fee:v.fee,paid:v.date,settled:'',movedOn:'',moved:0});l.stage=Math.max(l.stage,5)})}})}
function buyDomain(l){
  if(!initial(l))return toast('Locked until the setup payment is marked paid.',0,1);
  const sug=l.domain||slug(l.name).replace(/-/g,'')+'.com';
  const d=ask({title:'Buy & connect .com',text:`${l.name} has paid. Buy the domain on the registrar's site, connect it, then record it here.`,ok:'It is bought and live',
    fields:[{k:'domain',label:'Domain',v:sug,req:1,c:'c6'},{k:'registrar',label:'Registrar',type:'select',v:l.registrar,opts:[['Cloudflare','Cloudflare (~$11.17/yr)'],['Porkbun','Porkbun (~$11.81/yr)']],c:'c6'},{k:'cost',label:'What you paid',type:'number',v:REG[l.registrar].cost,c:'c6'},{k:'date',label:'Date bought',type:'date',v:isoDay(),req:1,c:'c6'},{k:'ok',label:'It opens in a browser with https and shows the live version of the site',type:'checkbox'}],
    extra:`<div class="row" style="margin-top:16px"><a class="b line" id="reg" target="_blank" rel="noopener">Open registrar</a><a class="b line" href="https://app.netlify.com/" target="_blank" rel="noopener">Open Netlify domains</a></div>`,
    onOk:v=>{const n=domainName(v.domain);if(!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(n))return'That does not look like a domain.';if(!v.ok)return'Open the domain and check it works, then tick the box.';
      commit(`${n} is live`,()=>{Object.assign(l,{domain:n,registrar:v.registrar,domainCost:v.cost,domainDate:v.date,domainYears:1,renewal:addMonths(v.date,12)});l.stage=Math.max(l.stage,6);roll(l)})}});
  const sync=()=>$('#reg',d).href=REG[$('#d-registrar',d).value].url(domainName($('#d-domain',d).value));sync();
  $('#d-registrar',d).onchange=e=>{$('#d-cost',d).value=REG[e.target.value].cost;sync()};$('#d-domain',d).oninput=sync;
}
function settle(l,p){ask({title:'Mark as settled in bank',text:`${l.name}. ${usd(net(p))} after PayPal fees.`,ok:'Mark settled',fields:[{k:'date',label:'Date it reached the bank',type:'date',v:isoDay(),req:1}],onOk:v=>{if(v.date<p.paid)return'It cannot settle before it was paid.';commit(`${usd(net(p))} settled`,()=>{p.settled=v.date;roll(l)})}})}
function move(l,p){ask({title:'Record Robinhood transfer',text:`Make the transfer yourself first. This only records it. Up to ${usd(net(p))} is available from this payment.`,ok:'Record transfer',fields:[{k:'amt',label:'Total moved from this payment',type:'number',v:net(p),c:'c6'},{k:'date',label:'Date moved',type:'date',v:isoDay(),req:1,c:'c6'}],onOk:v=>{if(v.amt<=0||v.amt>net(p))return`Enter an amount between $0.01 and ${usd(net(p))}.`;if(v.date<p.settled)return'It cannot move before it settled.';commit(`${usd(v.amt)} recorded as moved to Robinhood`,()=>{p.moved=v.amt;p.movedOn=v.date;roll(l)})}})}
function startMonthly(l){ask({title:`Start ${usd(l.retainer)}/mo`,text:`${l.name}. The first monthly payment is due one month after the setup payment.`,ok:'Start monthly',fields:[{k:'date',label:'First billing date',type:'date',v:addMonths(initial(l).paid,1),req:1}],onOk:v=>commit(`${l.name} is now on monthly`,()=>{l.nextBill=v.date;l.stage=9;l.canceled=false})})}
function logMonthly(l){ask({title:'Log monthly payment',text:l.name,ok:'Log payment',fields:[{k:'amount',label:'Amount received',type:'number',v:l.retainer,c:'c4'},{k:'fee',label:'PayPal fee',type:'number',v:estFee(l.retainer),c:'c4'},{k:'date',label:'Date paid',type:'date',v:isoDay(),req:1,c:'c4'}],onOk:v=>{if(v.amount<=0)return'Amount must be more than 0.';if(v.fee>v.amount)return'The fee cannot be bigger than the payment.';commit(`${usd(v.amount)} monthly logged`,()=>{l.payments.push({id:uid(),type:'monthly',amount:v.amount,fee:v.fee,paid:v.date,settled:'',movedOn:'',moved:0});l.nextBill=addMonths(l.nextBill||v.date,1)})}})}
function stepBack(l){const p=initial(l),s=l.stage;if(!s)return;if(s===5&&p)l.payments=l.payments.filter(x=>x!==p);if(s===6){l.domainDate='';l.renewal=''}if(s===7)p.settled='';if(s===8){p.moved=0;p.movedOn=''}if(s===9)l.nextBill='';if(s===2)l.sentAt='';l.stage--}
function edit(l){
  const isNew=!l;l=l||Object.assign(blankLead(),{demo:isDemo(),source:isDemo()?'demo':'manual'});const p=initial(l),paid=!!p;
  const d=ask({title:isNew?'Add lead':'Edit '+l.name,wide:1,ok:isNew?'Add lead':'Save',fields:[
    {h:'Business'},{k:'name',label:'Client name',v:l.name,req:1,c:'c6'},{k:'trade',label:'Trade',type:'select',v:l.trade,opts:Object.entries(TRADES).map(([k,t])=>[k,t.label]),c:'c3'},{k:'city',label:'City',v:l.city,req:1,c:'c3',ph:'Austin, TX'},{k:'phone',label:'Phone',type:'tel',v:l.phone,c:'c3'},{k:'email',label:'Email',type:'email',v:l.email,c:'c3'},{k:'address',label:'Address',v:l.address,c:'c6'},{k:'hoods',label:'Neighborhoods',v:l.hoods,hint:'Separate with commas. Used on the site.'},
    {h:'Pipeline'},{k:'stage',label:'Stage',type:'select',v:l.stage,opts:STAGES.map((s,i)=>[i,s]).filter(o=>paid||!l.stage?o[0]===l.stage:o[0]<5),dis:paid||!l.stage,hint:paid?'Moves with the money. Use Step back to fix a mistake.':l.stage?'Paid stages unlock after Mark paid.':'Finish the research to move past Lead.',c:'c4'},{k:'follow',label:'Next follow-up',type:'date',v:l.follow,c:'c4'},{k:'previewUrl',label:'Free preview URL',type:'url',v:l.previewUrl,c:'c4',ph:'https://name.netlify.app'},
    {h:'Money'},{k:'fee',label:'Initial fee',type:'number',v:l.fee,c:'c3',dis:paid},{k:'retainer',label:'Monthly retainer',type:'number',v:l.retainer,c:'c3'},{k:'paid',label:'Date paid',type:'date',v:p?.paid,c:'c3',dis:!paid},{k:'settled',label:'Date settled',type:'date',v:p?.settled,c:'c3',dis:!p?.settled},{k:'nextBill',label:'Next billing date',type:'date',v:l.nextBill,c:'c3',dis:l.stage!==9},
    {h:paid?'Domain':'Domain (locked until paid)'},{k:'domain',label:'Custom domain',v:l.domain,c:'c4',dis:!bought(l)},{k:'registrar',label:'Registrar',type:'select',v:l.registrar,opts:[['Cloudflare','Cloudflare'],['Porkbun','Porkbun']],c:'c4',dis:!bought(l)},{k:'domainCost',label:'Cost per year',type:'number',v:l.domainCost,c:'c4',dis:!bought(l)},{k:'renewal',label:'Renewal date',type:'date',v:l.renewal,c:'c4',dis:!bought(l)},
    {h:'Notes'},{k:'notes',label:'Notes',type:'area',v:l.notes},{k:'dnc',label:'Do not contact. They said no or asked you to stop.',type:'checkbox',v:l.dnc,c:'c6'},{k:'canceled',label:'Canceled. Stop counting their monthly fee.',type:'checkbox',v:l.canceled,c:'c6'}],
    extra:isNew?'':`<div class="row" style="margin-top:20px">${l.stage?'<button type="button" class="b line" data-back>Step back one stage</button>':''}${paid||!l.stage?'':'<button type="button" class="b line" data-paid>Mark paid</button>'}${bought(l)?'<button type="button" class="b line" data-renew>Log domain renewal</button>':''}<button type="button" class="b line" data-del>Delete lead</button></div>`,
    onOk:v=>{if(v.previewUrl&&!link(v.previewUrl))return'The preview URL must start with https://';if(paid&&!v.paid)return'Date paid is required.';if(p?.settled&&(!v.settled||v.settled<v.paid))return'Date settled must be on or after the date paid.';
      commit(isNew?`${v.name} added`:`${v.name} saved`,()=>{const{paid:pd,settled:st,stage,...rest}=v;if(rest.name!==l.name||rest.city!==l.city)l.msg='';Object.assign(l,rest,{domain:domainName(v.domain)});if(paid){p.paid=pd;if(p.settled)p.settled=st}else l.stage=+stage;if(isNew){S.leads.unshift(l);resId=l.id}})}});
  const on=(s,f)=>{const b=$(s,d);if(b)b.onclick=()=>{d.close();f()}};
  on('[data-back]',()=>commit(`${l.name} moved back`,()=>stepBack(l)));on('[data-paid]',()=>markPaid(l));on('[data-del]',()=>del(l));on('[data-renew]',()=>commit('Renewal logged',()=>{l.domainYears++;l.renewal=addMonths(l.renewal||isoDay(),12)}));
}
function del(l){ask({title:`Delete ${l.name}?`,text:l.payments.length?'This also removes their payments from your totals.':'This removes the lead and its site edits.',ok:'Delete',danger:1,onOk:()=>{commit(`${l.name} deleted`,()=>S.leads=S.leads.filter(x=>x!==l))}})}

/* ---------- overview ---------- */
function kpis(){const t=totals(),k={gross:usd(t.gross),fees:`${usd(t.fees)} went to PayPal fees`,paypal:usd(t.paypal),bank:usd(t.bank),rh:usd(t.rh),mrr:usd(t.mrr),act:`${t.act} active client${t.act===1?'':'s'}`,dom:usd(t.dom),live:`${t.live} live .com${t.live===1?'':'s'}`,profit:usd(t.profit),builds:String(t.builds)};
  STAGES.forEach((_,i)=>k['s'+i]=String(mine().filter(l=>l.stage===i).length));return k}
const clock=d=>d.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});
/* repaints only the numbers, so a refresh never interrupts typing */
function paint(){if(tab!=='overview')return;const k=kpis();$$('[data-k]').forEach(e=>{const v=k[e.dataset.k];if(v!==undefined&&e.textContent!==v){e.textContent=v;e.classList.remove('hit');void e.offsetWidth;e.classList.add('hit');const b=e.closest('[data-act=stage]');if(b)b.classList.toggle('has',v!=='0')}});const s=$('#synced');if(s)s.textContent=clock(synced)}
function sync(manual){const changed=pull();synced=new Date();if(changed){const d=$('#dlg');if(d.open){d.close();toast('Updated in another tab. Open that window again.')}render()}else paint();if(manual)toast('Stats refreshed')}
let timer;function tick(){clearInterval(timer);if(+S.settings.tick)timer=setInterval(()=>{if(!document.hidden)sync()},S.settings.tick*1000)}
addEventListener('storage',e=>{if(e.key===KEY)sync()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
function overview(){
  const k=kpis(),today=isoDay(),all=mine(),v=(n,c='v')=>`<div class="${c}" data-k="${n}">${k[n]}</div>`,sm=n=>`<small data-k="${n}">${k[n]}</small>`;
  const rows=all.filter(l=>(stageF===null||l.stage===stageF)&&(!q||[l.name,l.city,TRADES[l.trade]?.label,l.notes].join(' ').toLowerCase().includes(q.toLowerCase())));
  const url=(u,l)=>!u?'':l.demo||!link(u)?H(u.replace(/^https?:\/\//,'')):`<a href="${H(u)}" target="_blank" rel="noopener">${H(u.replace(/^https?:\/\//,''))}</a>`;
  const led=all.flatMap(l=>l.payments.map(p=>({l,p}))).sort((a,b)=>b.p.paid.localeCompare(a.p.paid));
  const due=all.filter(active).sort((a,b)=>(a.nextBill||'').localeCompare(b.nextBill||''));
  return`<div class="hd"><div><h1>Money and pipeline</h1></div><div class="row"><button class="b" data-act="csv">Export CSV</button>${isDemo()?'':'<button class="b" data-act="backup">Save backup</button>'}<button class="b go" data-act="add">Add lead</button></div></div>
  <div class="sync"><span><span class="mono">Last synced</span> <span id="synced">${clock(synced)}</span></span><div class="row"><label for="tick">Auto refresh</label><select id="tick">${[[0,'Off'],[15,'15 sec'],[30,'30 sec'],[60,'1 min'],[300,'5 min']].map(([n,t])=>`<option value="${n}" ${+S.settings.tick===n?'selected':''}>${t}</option>`).join('')}</select><button class="b sm" data-act="refresh">Refresh Stats</button></div></div>
  <section aria-label="Money flow" class="flow"><div><span class="mono">Total revenue collected</span>${v('gross')}${sm('fees')}</div><div><span class="mono">Pending in PayPal</span>${v('paypal')}<small>After fees</small></div><div><span class="mono">Settled in bank</span>${v('bank')}<small>Not moved yet</small></div><div><span class="mono">Moved to Robinhood</span>${v('rh')}<small>Recorded by you</small></div></section>
  <section aria-label="Key numbers" class="kp"><div><span class="mono">MRR</span>${v('mrr')}${sm('act')}</div><div><span class="mono">Domain costs</span>${v('dom')}${sm('live')}</div><div><span class="mono">Net profit</span>${v('profit')}<small>After fees and domains</small></div><div><span class="mono">Active builds</span>${v('builds')}<small>Built, not yet settled</small></div></section>
  <div class="stages" role="group" aria-label="Filter by stage">${STAGES.map((s,i)=>`<button data-act="stage" data-i="${i}" class="${k['s'+i]!=='0'?'has':''}" aria-pressed="${stageF===i}"><span>${H(s)}</span><b data-k="s${i}">${k['s'+i]}</b></button>`).join('')}</div>
  <section class="panel"><div class="between"><div><h2>Pipeline</h2><p class="sub">${stageF===null?`${rows.length} lead${rows.length===1?'':'s'}`:`Showing ${H(STAGES[stageF])}`}</p></div><div class="row">${stageF===null?'':'<button class="b line" data-act="allstages">Show all</button>'}<input id="q" type="search" aria-label="Search leads" placeholder="Search leads" value="${H(q)}" style="width:220px"></div></div>
  ${rows.length?`<div class="tw"><table><thead><tr><th class="stick">Client</th><th>Next step</th><th>Stage</th><th>Website check</th><th>Trade</th><th>City</th><th>Initial fee</th><th>Monthly</th><th>Payment</th><th>Date paid</th><th>Date settled</th><th>Moved to Robinhood</th><th>Next billing</th><th>Free preview URL</th><th>Custom domain</th><th>Registrar</th><th>Domain cost</th><th>Renewal</th><th>Next follow-up</th><th>Notes</th><th>Actions</th></tr></thead><tbody>${rows.map(l=>{const p=initial(l),[ps,pc]=payState(l),B=bought(l);return`<tr><td class="stick"><button data-act="edit" data-id="${l.id}"><b>${H(l.name)}</b></button>${l.dnc?'<span class="chip r">Do not contact</span>':''}</td>
  <td>${l.skip?`<button class="b sm line" data-act="unskip" data-id="${l.id}">Reopen</button>`:l.stage<9&&!l.dnc&&!l.canceled?`<button class="b sm go" data-act="next" data-id="${l.id}">${l.stage===0&&canBuild(l)?'Generate Spec Site':NEXT[l.stage]}</button>`:active(l)?`<button class="b sm line" data-act="monthly" data-id="${l.id}">Log monthly</button>`:''}</td><td>${H(STAGES[l.stage])}</td><td><span class="chip ${({y:'g',n:'w'})[SITE[l.research.site]?.[1]]||''}">${l.skip?'Skipped':H((SITE[l.research.site]||SITE[''])[0])}</span></td><td>${H(TRADES[l.trade]?.label)}</td><td>${H(l.city)}</td>
  <td><input class="num" type="number" min="0" step="1" data-inl="fee" data-id="${l.id}" value="${l.fee}" ${p?'disabled':''} aria-label="Initial fee for ${H(l.name)}"></td><td><input class="num" type="number" min="0" step="1" data-inl="retainer" data-id="${l.id}" value="${l.retainer}" aria-label="Monthly retainer for ${H(l.name)}"></td>
  <td><span class="chip ${pc}">${ps}</span></td><td>${nice(p?.paid)}</td><td>${nice(p?.settled)}</td><td>${p?.moved>0?'Y, '+usd(p.moved):'N'}</td><td>${nice(l.nextBill)}</td><td>${url(l.previewUrl,l)}</td><td>${B?url('https://'+l.domain,l):p?'Ready to buy':'Locked until paid'}</td><td>${B?H(l.registrar):''}</td><td>${B?usd(l.domainCost):''}</td><td>${nice(l.renewal)}</td><td>${l.follow?`<span class="${l.follow<=today?'chip w':''}">${nice(l.follow)}</span>`:''}</td><td class="wrapx">${H(l.notes)}</td>
  <td><button class="b sm line" data-act="edit" data-id="${l.id}">Edit</button> <button class="b sm line" data-act="del" data-id="${l.id}" aria-label="Delete ${H(l.name)}">Delete</button></td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty">${all.length?'No leads match that.':'No leads yet. Add one, or search in Lead Finder.'}</div>`}</section>
  <div class="two"><section class="panel"><h2>Monthly billing</h2><p class="sub">Who owes the monthly fee, soonest first.</p>${due.map(l=>`<div class="due"><div><b>${H(l.name)}</b><br><span class="${l.nextBill<=today?'chip w':'mono'}">${l.nextBill<=today?'Due ':'Next '}${nice(l.nextBill)}</span> ${usd(l.retainer)}</div><div class="row"><button class="b sm line" data-act="remind" data-id="${l.id}">Copy reminder</button><button class="b sm go" data-act="monthly" data-id="${l.id}">Log payment</button></div></div>`).join('')||'<div class="empty">No monthly clients yet.</div>'}</section>
  <section class="panel"><h2>Every payment</h2><p class="sub">Each payment moves from PayPal to the bank to Robinhood.</p>${led.length?`<div class="tw"><table><thead><tr><th>Client</th><th>Type</th><th>Paid</th><th>Amount</th><th>Fee</th><th>Net</th><th>Where it is</th></tr></thead><tbody>${led.map(({l,p})=>`<tr><td>${H(l.name)}</td><td>${p.type==='initial'?'Setup':'Monthly'}</td><td>${nice(p.paid)}</td><td>${usd(p.amount)}</td><td>${usd(p.fee)}</td><td>${usd(net(p))}</td><td>${!p.settled?`<button class="b sm go" data-act="psettle" data-id="${l.id}" data-p="${p.id}">Mark settled</button>`:p.moved<net(p)?`<button class="b sm go" data-act="pmove" data-id="${l.id}" data-p="${p.id}">${p.moved?`${usd(p.moved)} moved, update`:'Move to Robinhood'}</button>`:`<span class="chip g">Robinhood ${nice(p.movedOn)}</span>`}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Payments show up here once a client pays.</div>'}</section></div>`;
}
function csv(){
  const c=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const head=['Client Name','Trade','City','Phone','Stage','Website Check','Override Note','Initial Fee','Monthly Retainer','Payment Status','Date Paid','Date Settled','Moved to Robinhood','Amount Moved','Next Billing Date','Free Preview URL','Custom Domain','Registrar','Domain Cost','Renewal Date','Next Follow-up','Notes','Total Collected','PayPal Fees'];
  const rows=mine().map(l=>{const p=initial(l),B=bought(l),sum=f=>round2(l.payments.reduce((a,x)=>a+f(x),0));return[l.name,TRADES[l.trade]?.label,l.city,l.phone,STAGES[l.stage],l.skip?'Skipped':(SITE[l.research.site]||SITE[''])[0],l.research.override?l.research.overrideNote:'',l.fee,l.retainer,payState(l)[0],p?.paid,p?.settled,p?.moved>0?'Y':'N',sum(x=>x.moved),l.nextBill,l.previewUrl,l.domain,B?l.registrar:'',B?l.domainCost:'',l.renewal,l.follow,l.notes,sum(x=>x.amount),sum(x=>x.fee)]});
  dl('agency-'+(isDemo()?'DEMO-':'')+'pipeline-'+isoDay()+'.csv','\ufeff'+[head,...rows].map(r=>r.map(c).join(',')).join('\r\n'),'text/csv');
}
function dl(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}

/* ---------- lead finder: Google Places API (New) ---------- */
const Places={
  async call(body,mask){const r=await fetch('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':S.settings.googleKey,'X-Goog-FieldMask':mask},body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error?.message||'Google returned error '+r.status);return j},
  async search(f,token){
    if(!token||!f.center){const g=await this.call({textQuery:f.city,pageSize:1},'places.location');f.center=g.places?.[0]?.location;if(!f.center)throw new Error('Google could not find that city.')}
    const body={textQuery:`${TRADES[f.trade].noun} in ${f.city}`,pageSize:20,locationBias:{circle:{center:f.center,radius:Math.min(50000,f.radius*1609.34)}}};if(token)body.pageToken=token;
    const j=await this.call(body,'nextPageToken,'+['id','displayName','formattedAddress','nationalPhoneNumber','websiteUri','googleMapsUri','rating','userRatingCount','location','businessStatus'].map(x=>'places.'+x).join(','));
    return{token:j.nextPageToken||'',list:(j.places||[]).filter(p=>!p.businessStatus||p.businessStatus==='OPERATIONAL').map(p=>({key:'g:'+p.id,placeId:p.id,name:p.displayName?.text||'Unnamed',trade:f.trade,city:f.city,address:p.formattedAddress||'',phone:p.nationalPhoneNumber||'',website:p.websiteUri||'',rating:p.rating,count:p.userRatingCount||0,maps:p.googleMapsUri||'',dist:miles(f.center,p.location)})).filter(p=>p.dist<=f.radius)};
  }
};
Places.details=async function(id){const r=await fetch('https://places.googleapis.com/v1/places/'+encodeURIComponent(id),{headers:{'X-Goog-Api-Key':S.settings.googleKey,'X-Goog-FieldMask':'nationalPhoneNumber,websiteUri,regularOpeningHours.weekdayDescriptions,rating,userRatingCount,reviews,googleMapsUri'}});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error?.message||'Google returned error '+r.status);return j};
const miles=(a,b)=>{if(!a||!b)return 0;const r=x=>x*Math.PI/180,h=Math.sin(r(b.latitude-a.latitude)/2)**2+Math.cos(r(a.latitude))*Math.cos(r(b.latitude))*Math.sin(r(b.longitude-a.longitude)/2)**2;return 7917.5*Math.asin(Math.sqrt(h))};
function mockSearch(f){let h=[...(f.trade+f.city.toLowerCase())].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);const rnd=()=>(h=(h*1664525+1013904223)>>>0)/4294967296;const first=[...DEMO_WORDS.first],out=[];
  for(let i=0;i<10;i++){const w=first.splice(Math.floor(rnd()*first.length),1)[0],n=w+' '+DEMO_WORDS[f.trade][Math.floor(rnd()*3)],site=rnd()<.3;out.push({key:'d:'+slug(n+f.city),name:n,trade:f.trade,city:f.city,address:f.city,phone:`(${f.city.toLowerCase().startsWith('austin')?512:555}) 555-01${String(10+Math.floor(rnd()*89))}`,website:site?'https://'+slug(n)+'.example':'',rating:+(3.9+rnd()*1.1).toFixed(1),count:4+Math.floor(rnd()*180),maps:'',dist:+(rnd()*30).toFixed(1),demo:true})}
  return out.filter(x=>x.dist<=f.radius)}
async function runFind(more){
  if(find.busy)return;if(!more){find.trade=$('#ft').value;find.city=$('#fc').value.trim();find.radius=+$('#fr').value;find.res=null;find.token='';find.center=null}
  if(!find.city)return toast('Type a city first.',0,1);
  if(isDemo()){find.demo=true;find.res=mockSearch(find);return render()}
  if(!S.settings.googleKey)return toast('Add your Google key in Settings, or add a business by hand.',0,1);
  find.demo=false;find.busy=true;find.err='';render();
  try{const r=await Places.search(find,more?find.token:'');const seen=new Set((find.res||[]).map(x=>x.key));find.res=[...(find.res||[]),...r.list.filter(x=>!seen.has(x.key))];find.token=r.token}catch(e){find.err=e.message}
  find.busy=false;if(tab==='finder')render();
}
const inPipe=r=>mine().find(l=>r.placeId?l.placeId===r.placeId:l.name===r.name&&l.city===r.city);
function addFound(r){let l=inPipe(r);if(!l){l=Object.assign(blankLead(),{name:r.name,trade:r.trade,city:r.city,address:r.demo?'':r.address,phone:r.phone,placeId:r.placeId||'',source:r.demo?'demo':'google',demo:!!r.demo,notes:''});if(r.website)Object.assign(l.research,{site:'has',siteUrl:r.demo?'https://example.com':r.website});S.leads.unshift(l);save()}return l}
function finder(){
  if(!find.res&&isDemo()){find.demo=true;find.res=mockSearch(find)}
  const list=(find.res||[]).filter(r=>!find.none||!r.website).sort((a,b)=>b.count-a.count);
  return`<div class="hd"><div><h1>Lead finder</h1><p>${isDemo()?'Demo mode: these businesses are made up.':S.settings.googleKey?'Searching live Google Maps listings.':'Add your Google key in Settings to search, or add a business you found yourself.'}</p></div>${isDemo()?'':'<button class="b" data-act="add">Add a business by hand</button>'}</div>
  <section class="panel"><form id="ff" class="grid"><div class="f c3"><label for="ft">Trade</label><select id="ft">${Object.entries(TRADES).map(([k,t])=>`<option value="${k}" ${k===find.trade?'selected':''}>${t.label}</option>`).join('')}</select></div><div class="f c4"><label for="fc">City or area</label><input id="fc" value="${H(find.city)}"></div><div class="f c3"><label for="fr">Radius</label><select id="fr">${[5,10,25,30].map(r=>`<option value="${r}" ${r===find.radius?'selected':''}>${r} miles</option>`).join('')}</select></div><div class="f" style="grid-column:span 2;align-content:end"><button class="b go" style="justify-content:center" ${find.busy?'disabled':''}>${find.busy?'Searching':'Search'}</button></div>
  <div class="ck c12"><input type="checkbox" id="fn" ${find.none?'checked':''}><label for="fn">Only businesses with no website listed</label></div></form>
  ${find.err?`<p class="note" role="alert" style="margin-top:18px">${H(find.err)}</p>`:''}
  ${find.res?(list.length?`<div class="tw"><table><thead><tr><th class="stick">Business</th><th>Action</th><th>Phone</th><th>Rating</th><th>Website</th><th>Distance</th><th>Address</th></tr></thead><tbody>${list.map(r=>{const l=inPipe(r);return`<tr><td class="stick"><b>${H(r.name)}</b>${r.demo?'<span class="chip">Demo</span>':link(r.maps)?`<a href="${H(r.maps)}" target="_blank" rel="noopener">Google Maps</a>`:''}</td><td><button class="b sm go" data-act="spec" data-key="${H(r.key)}">${l?.stage>0?'Open site':l&&canBuild(l)?'Generate Spec Site':r.website?'Audit':'Start research'}</button> ${l?'<span class="chip">In pipeline</span>':`<button class="b sm line" data-act="savelead" data-key="${H(r.key)}">Save lead</button>`}</td><td>${H(r.phone)||'None listed'}</td><td>${r.rating?`${r.rating} (${r.count})`:'No reviews'}</td><td>${r.website?`<span class="chip w">Has Site - Audit/Skip</span>${r.demo?'':` <a href="${H(link(r.website))}" target="_blank" rel="noopener">Open</a>`}`:'<span class="chip g">None on Google</span>'}</td><td>${r.dist.toFixed(1)} mi</td><td class="wrapx">${H(r.address)}</td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty">${find.res.length?'Every business here already has a website. Load more or try another area.':'Nothing found. Try a bigger radius.'}</div>`)+(find.token?`<button class="b line" style="margin-top:16px" data-act="more" ${find.busy?'disabled':''}>Load 20 more</button>`:''):(find.busy?'<div class="empty">Searching Google Maps</div>':find.err?'':'<div class="empty">Pick a trade and city, then search.</div>')}
  <p class="sub" style="margin-top:14px">No website on Google does not always mean no website. The research step checks that before you can build.</p></section>`;
}

/* ---------- research ---------- */
const gDet={}, dom={};
function gate(l){const c=checks(l),left=c.filter(x=>!x[1]).length;return`<h2>${left?`${left} left to finish`:'Ready to build'}</h2><ul>${c.map(([t,ok])=>`<li class="${ok?'ok':''}">${H(t)}<span class="mono" style="margin-left:auto">${ok?'Done':'To do'}</span></li>`).join('')}</ul><button class="b go" data-act="buildsite" data-id="${l.id}" ${canBuild(l)?'':'disabled'}>Generate Spec Site</button><button class="b line" data-act="skip" data-id="${l.id}">Skip this lead</button>`}
const guesses=l=>{const n=slug(l.name).replace(/-/g,''),c=slug((l.city||'').split(',')[0]).replace(/-/g,'');return[...new Set([n+'.com',n+c+'.com',slug(l.name)+'.com'])].filter(x=>x.length>6&&x.length<68)};
async function checkDomains(l){
  if(l.demo)return toast('Domain check only runs on real leads.',0,1);dom[l.id]='busy';render();
  dom[l.id]=await Promise.all(guesses(l).map(async d=>{try{const j=await(await fetch('https://dns.google/resolve?type=A&name='+d,{credentials:'omit'})).json();return[d,j.Status===3?'free':j.Answer?.length?'live':'unsure']}catch(e){return[d,'unsure']}}));if(tab==='research')render()}
async function loadDetails(l){try{const g=await Places.details(l.placeId),r=l.research;gDet[l.id]=g;if(!l.phone&&g.nationalPhoneNumber)l.phone=g.nationalPhoneNumber;if(!r.hours&&g.regularOpeningHours)r.hours=g.regularOpeningHours.weekdayDescriptions.join('\n');if(!r.rating&&g.rating)r.rating=String(g.rating);if(!r.count&&g.userRatingCount)r.count=String(g.userRatingCount);if(!r.site&&g.websiteUri){r.site='has';r.siteUrl=g.websiteUri}save();if(tab==='research')render()}catch(e){toast(e.message,0,1)}}
function research(){
  const list=mine().filter(l=>l.stage===0&&!l.skip&&!l.dnc);
  if(!list.length)return`<div class="hd"><h1>Research</h1></div><section class="panel"><div class="empty">Nothing waiting for research. Find a business in Lead finder first.</div></section>`;
  if(!list.some(l=>l.id===resId))resId=list[0].id;const l=L(resId),r=l.research,q2=encodeURIComponent(`"${l.name}" ${l.city}`),V=SITE[r.site]||SITE[''],g=gDet[l.id],D=dom[l.id];
  const out=(h,t)=>`<a class="b sm line" href="${h}" target="_blank" rel="noopener">${t}</a>`;
  const f=(k,lab,o={})=>`<div class="f ${o.c||'c12'}"><label for="r-${k}">${lab}</label>${o.area?`<textarea id="r-${k}" data-res="${k}" placeholder="${H(o.ph||'')}">${H(r[k])}</textarea>`:`<input id="r-${k}" type="${o.t||'text'}" data-res="${k}" value="${H(o.v??r[k])}" placeholder="${H(o.ph||'')}">`}${o.h?`<small>${o.h}</small>`:''}</div>`;
  const ck=(k,t,c='c12')=>`<div class="ck ${c}"><input type="checkbox" id="r-${k}" data-res="${k}" ${r[k]?'checked':''}><label for="r-${k}">${t}</label></div>`;
  const ld=(k,lab,c,h)=>`<div class="f ${c}"><label for="l-${k}">${lab}</label><input id="l-${k}" data-lead="${k}" value="${H(l[k])}">${h?`<small>${h}</small>`:''}</div>`;
  return`<div class="hd"><div><h1>Research</h1><p>Every business gets checked here before you can build its site.</p></div><div class="f" style="min-width:280px"><label for="rl" style="color:var(--body)">Business</label><select id="rl">${list.map(x=>`<option value="${x.id}" ${x.id===l.id?'selected':''}>${H(x.name)}</option>`).join('')}</select></div></div>
  <div class="rsch"><div>
  <section class="panel"><h2>1. Do they already have a website?</h2><p class="sub">Open these and look. Google listings miss websites all the time.</p>
  <div class="row" style="margin-top:16px">${out('https://www.google.com/search?q='+q2,'Search Google')}${out('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l.name+' '+l.city)+(l.placeId?'&query_place_id='+encodeURIComponent(l.placeId):''),'Open Google listing')}${out('https://www.google.com/search?q='+encodeURIComponent(`site:facebook.com "${l.name}" ${l.city}`),'Look for Facebook')}<button class="b sm line" data-act="domains" data-id="${l.id}" ${D==='busy'?'disabled':''}>${D==='busy'?'Checking':'Check likely domains'}</button></div>
  ${Array.isArray(D)?`<div style="margin-top:14px">${D.map(([d,st])=>`<div class="due"><span>${st==='live'?`<a href="https://${H(d)}" target="_blank" rel="noopener">${H(d)}</a>`:H(d)}</span><span class="chip ${st==='live'?'w':''}">${st==='live'?'Something is there, open it':st==='free'?'Nothing there':'Could not tell'}</span></div>`).join('')}<p class="sub">These are guesses from the name. A match could be a different business.</p></div>`:''}
  <div class="grid" style="margin-top:16px">${ck('google','I searched Google for the name and city')}${ck('listing','I opened their Google listing and it is the right business')}</div>
  <div class="seg" role="group" aria-label="Website result" style="margin-top:16px;flex-wrap:wrap">${[['none','No website'],['social','Social page only'],['has','Has a website']].map(([k,t])=>`<button data-act="siteis" data-id="${l.id}" data-v="${k}" aria-pressed="${r.site===k}">${t}</button>`).join('')}</div>
  <p class="verdict ${V[1]}">${V[0]}</p>
  ${r.site==='has'?`<div class="grid" style="margin-top:16px">${f('siteUrl','Their website',{t:'url',ph:'https://'})}<p class="note c12">Skip this one unless their site is clearly hurting them, like it is broken or does not work on phones.</p>${ck('override','This is a redesign pitch. Build one anyway.')}${f('overrideNote','What is wrong with their current site',{area:1,ph:'Example: text runs off the screen on phones and the quote form gives an error',h:'At least 15 characters. Write what you saw yourself.'})}</div>`:''}</section>
  <section class="panel"><div class="between"><div><h2>2. Quick brief</h2><p class="sub">Write what you found. This is what goes on the site.</p></div>${!l.demo&&l.placeId&&S.settings.googleKey?`<button class="b sm line" data-act="details" data-id="${l.id}">Load Google details</button>`:''}</div>
  <div class="grid" style="margin-top:16px">${f('services','Services they offer',{area:1,ph:'Roof repair\nGutter cleaning | Single-story homes only',h:'One per line, up to 4. Add details after a | if you have them.'})}${ld('hoods','Neighborhoods or areas','c12','Separate with commas.')}
  ${g?.reviews?.length?`<div class="c12"><span class="mono">Reviews from Google</span><p class="sub">Read these and write the themes yourself. They are not saved and never go on the site.</p>${g.reviews.map(x=>`<div class="quote"><b>${H(x.authorAttribution?.displayName||'Google user')}</b>, ${H(x.rating)} stars<br>${H(x.text?.text||'')}</div>`).join('')}</div>`:''}
  ${f('themes','What reviews keep mentioning',{area:1,ph:'Shows up on time\nExplains the price first',h:'One per line, in your own words. Only things more than one person said.'})}${ck('noReviews','They have no reviews to read')}
  ${ld('phone','Phone','c6')}${f('accent','Accent color',{t:'color',c:'c6',v:/^#[0-9a-f]{6}$/i.test(r.accent)?r.accent:TRADES[l.trade].accent,h:'Starts matched to the trade.'})}${ck('phoneOk','The phone number matches their listing')}
  ${f('hours','Hours',{area:1,ph:'Mon to Fri, 8 AM to 5 PM'})}${ck('noHours','No hours listed')}</div></section>
  <section class="panel"><h2>3. Real facts only</h2><p class="sub">Leave anything you cannot prove blank. Blank facts stay off the site.</p>
  <div class="grid" style="margin-top:16px">${f('rating','Google rating',{c:'c6',ph:'4.8'})}${f('count','Number of Google reviews',{c:'c6',ph:'64'})}${[['years','Years in business','12'],['cred','License or insurance','License #12345'],['warranty','Warranty','5y']].map(([k,t,ph])=>f(k,t,{c:'c4',ph})+`<div class="f" style="grid-column:span 8"><label for="r-${k}Src">Where you found it</label><input id="r-${k}Src" data-res="${k}Src" value="${H(r[k+'Src'])}" placeholder="Their Facebook page, state license lookup, the owner"></div>`).join('')}${ck('honest','Everything here came from a real source. I did not make anything up.')}</div></section>
  </div><aside class="gate" id="gate" aria-label="Research checklist">${gate(l)}</aside></div>`;
}

/* ---------- generator ---------- */
const GF=[['accent','Accent color','color'],['pill','Badge text'],['head','Headline (3 lines)','area'],['sub','Intro paragraph','area']];
function liveBlock(l){if(!initial(l))return'Unlocks once the setup payment is marked paid.';if(!siteFor(l).verified)return'Get the owner to approve the facts and wording first.';return''}
function generator(){
  const list=mine().filter(l=>l.stage>0);if(!list.length)return`<div class="hd"><h1>Spec site generator</h1></div><section class="panel"><div class="empty">No sites yet. Finish the research on a lead to unlock its site.</div></section>`;
  if(!list.some(l=>l.id===genId))genId=(list.find(l=>l.stage===1)||list[0]).id;const l=L(genId),s=siteFor(l);
  const fi=(k,lab,t,h)=>`<div class="f"><label for="g-${k}">${lab}</label>${t==='area'?`<textarea id="g-${k}" data-site="${k}">${H(s[k])}</textarea>`:`<input id="g-${k}" type="${t||'text'}" data-site="${k}" value="${H(s[k])}">`}${h?`<small>${h}</small>`:''}</div>`;
  const lf=(k,lab,h,t)=>`<div class="f"><label for="l-${k}">${lab}</label><input id="l-${k}" type="${t||'text'}" data-lead="${k}" value="${H(l[k])}">${h?`<small>${h}</small>`:''}</div>`;
  return`<div class="hd"><div><h1>Spec site generator</h1></div></div><div class="gen"><section class="panel ctl"><div class="f"><label for="gl">Lead</label><select id="gl">${list.map(x=>`<option value="${x.id}" ${x.id===l.id?'selected':''}>${H(x.name)}</option>`).join('')}</select></div>
  <div class="row"><button class="b go" data-act="dlsite">Download index.html</button><a class="b line" href="https://app.netlify.com/drop" target="_blank" rel="noopener">Open Netlify Drop</a></div>
  ${lf('previewUrl','Free preview URL','Put index.html in a folder, drop it on Netlify for a free link, then paste the link here. No .com until they pay.','url')}
  <fieldset><legend>Business</legend>${lf('name','Name')}${lf('phone','Phone')}${lf('city','City')}${lf('hoods','Neighborhoods','Separate with commas.')}</fieldset>
  <fieldset><legend>Look and words</legend>${GF.map(f=>fi(...f)).join('')}${fi('services','Services','area','One per line: title | description | tag')}</fieldset>
  <fieldset><legend>Facts to confirm</legend><p class="note">Only facts from your research are filled in. Add more only when the owner gives them to you. Blank ones stay off the site.</p>${fi('years','Years working')}${fi('jobs','Jobs finished')}${fi('warranty','Warranty')}${fi('happy','Would hire again')}${fi('cred','License or insurance')}${fi('reviews','Reviews','area','Real 5-star reviews the owner said you can use. One per line: name | area | quote')}${fi('instagram','Instagram link')}${fi('facebook','Facebook link')}<div class="ck"><input type="checkbox" id="g-verified" data-site="verified" ${s.verified?'checked':''}><label for="g-verified">The owner approved every fact and promise on this page</label></div></fieldset>
  <fieldset><legend>Live version</legend><p class="sub" id="lb">${H(liveBlock(l)||'Ready. This version has no preview banner and a working contact form on Netlify.')}</p><div class="row"><button class="b go" data-act="dllive" id="lbtn" ${liveBlock(l)?'disabled':''}>Download live site</button><button class="b line" data-act="resetsite">Reset text</button></div></fieldset></section>
  <section class="stage" aria-label="Live preview"><div class="bar"><div class="seg"><button data-act="dev" data-v="desktop" aria-pressed="${dev==='desktop'}">Desktop</button><button data-act="dev" data-v="mobile" aria-pressed="${dev==='mobile'}">Mobile</button></div><button class="b sm" data-act="full">Open full size</button></div><div class="view"><iframe title="Preview of ${H(l.name)}" sandbox="allow-scripts allow-forms"></iframe></div></section></div>`;
}
function fit(){const v=$('.view');if(!v)return;const f=$('iframe',v),w=dev==='mobile'?390:1280,k=Math.min(1,v.clientWidth/w);f.style.width=w+'px';f.style.height=v.clientHeight/k+'px';f.style.transform=`scale(${k})`;f.style.left=Math.max(0,(v.clientWidth-w*k)/2)+'px'}
let pt;const preview=(now)=>{clearTimeout(pt);pt=setTimeout(()=>{const f=$('.view iframe'),l=L(genId);if(f&&l){f.srcdoc=generateSite(l);fit()}},now?0:500)};
addEventListener('resize',fit);

/* ---------- outreach ---------- */
function draft(l){
  const me=S.settings.me||'[your name]',c=(l.city||'town').split(',')[0],u=l.previewUrl||'[preview link]',n=l.name;
  if(l.stage===3||l.stage===4)return`Glad you like it! It's ${usd(l.fee).replace('.00','')} to launch on your own .com, then ${usd(l.retainer).replace('.00','')}/mo starting next month for hosting, the domain and small edits. You can pay here: ${S.settings.paypal||'[PayPal link]'} and I'll get it live.`;
  if(l.research.site==='has')return`Hey, I'm ${me}, I make websites around ${c}. I looked at ${n}'s site and made a free sample of how a new one could look: ${u}\n\nIt's a draft so the wording isn't final. Want me to change anything? If it's not for you, tell me and I'll leave you alone.`;
  return[`What's up, is this ${n}? I'm ${me}, I make websites around ${c}. Didn't see one on your Google listing so I mocked one up for you: ${u}\n\nIt's a draft, so the wording isn't final. Like it or hate it, tell me what you think. If you're not interested just say so and I won't text again.`,
   `Hey, ${me} here, I build sites for local businesses in ${c}. I made a free preview for ${n}, take a look when you get a sec: ${u}\n\nIt's a draft so the wording isn't final. Want me to change anything? If it's not for you, tell me and I'll leave you alone.`,
   `Hey ${n}! I'm ${me}, I do websites in ${c}. Saw you don't have a site on Google, so I put one together to show you: ${u}\n\nNo charge to look, it's just a sample. Worth a quick chat? If not, say no and I won't bug you.`][l.variant%3];
}
const opener=l=>{const me=S.settings.me||'[your name]',c=(l.city||'town').split(',')[0],has=l.research.site==='has';return`Hey, is this the owner? My name's ${me}, I make websites for local businesses around ${c}. ${has?'I had a look at your site and made you a free sample of a new one.':"I found you on Google but couldn't find a website, so I made you a free sample."} Can I text you the link?`};
const msgOf=l=>l.msg||draft(l);
const fake=l=>l.demo&&(toast('Demo numbers are fake, so there is nobody to contact.',0,1),true);
function block(l,m=msgOf(l)){if(/\[(your name|preview link|PayPal link)\]/.test(m)){const x=m.match(/\[(your name|preview link|PayPal link)\]/)[1];return x==='preview link'?'Add the free preview URL first.':x==='your name'?'Add your name in Settings first.':'Add the PayPal link in Settings first.'}if(e164(l.phone).length<11)return'This lead needs a full phone number.';return''}
function outreach(){
  const list=mine().filter(l=>l.stage>=1&&l.stage<=4&&!l.dnc).sort((a,b)=>a.stage-b.stage);
  return`<div class="hd"><div><h1>Outreach queue</h1><p>Call first. Text or WhatsApp them only after they say yes to getting the link. You send everything yourself.</p></div></div>
  ${list.length?`<div class="outs">${list.map(l=>{const m=msgOf(l),b=block(l,m),w=l.channel==='whatsapp';return`<article class="panel" data-card="${l.id}"><div class="between"><div><h3>${H(l.name)}</h3><p class="sub">${H(l.phone)||'No phone'} ${l.demo?'<span class="chip">Demo, fake number</span>':''}</p></div><span class="chip ${l.stage>1?'g':'k'}">${H(STAGES[l.stage])}</span></div>
  <div class="between"><div class="seg" role="group" aria-label="Channel"><button data-act="chan" data-id="${l.id}" data-v="sms" aria-pressed="${!w}">SMS</button><button data-act="chan" data-id="${l.id}" data-v="whatsapp" aria-pressed="${w}">WhatsApp</button></div><button class="b sm line" data-act="shuffle" data-id="${l.id}">${l.stage<3?'Try another draft':'Reset draft'}</button></div>
  ${l.previewUrl||l.stage>2?'':`<div class="f"><label for="u-${l.id}">Free preview URL</label><input id="u-${l.id}" type="url" data-url="${l.id}" placeholder="https://name.netlify.app"></div>`}
  ${l.stage<3?`<div><span class="mono">Say this on the call</span><p class="sub">${H(opener(l))}</p></div>`:''}
  <div class="f"><label for="m-${l.id}">${l.stage===2?'Follow-up or resend':l.stage>2?'Payment message':'First message'}</label><textarea id="m-${l.id}" data-msg="${l.id}">${H(m)}</textarea><small data-count>${m.length} characters</small></div>
  <p class="note" data-block ${b?'':'hidden'}>${H(b)}</p>
  <div class="row"><button class="b go" data-act="call" data-id="${l.id}">Call</button>${S.settings.webhook?`<button class="b line" data-act="send" data-id="${l.id}" ${b||l.demo?'disabled':''}>Approve & Send</button>`:''}<button class="b line" data-act="copy" data-id="${l.id}">Copy Text</button>${w?`<button class="b line" data-act="wa" data-id="${l.id}">Open in WhatsApp (wa.me)</button>`:`<button class="b line" data-act="smsapp" data-id="${l.id}">Open in Messages</button>`}</div>
  <div class="row">${l.stage===1?`<button class="b sm line" data-act="sent" data-id="${l.id}">I sent it</button>`:l.stage<4?`<button class="b sm line" data-act="next" data-id="${l.id}">${NEXT[l.stage]}</button>`:`<button class="b sm line" data-act="next" data-id="${l.id}">Mark paid</button>`}<button class="b sm line" data-act="dnc" data-id="${l.id}">They said no</button>${l.sentAt?`<span class="sub">Sent ${nice(l.sentAt)}</span>`:''}</div></article>`}).join('')}</div>`:'<section class="panel"><div class="empty">No built sites waiting. Generate one from Lead finder and it shows up here.</div></section>'}`;
}
function markSent(l,msg){commit(msg||`${l.name}: marked as sent`,()=>{l.sentAt=isoDay();if(l.stage===1){l.stage=2;l.follow=isoDay(3)}})}
async function copy(t,ok){try{await navigator.clipboard.writeText(t)}catch(e){const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();const done=document.execCommand('copy');a.remove();if(!done)return toast('Could not copy. Select the text and copy it yourself.',0,1)}toast(ok)}
async function send(l,btn){
  const m=msgOf(l),b=block(l,m);if(b)return toast(b,0,1);if(l.dnc||l.demo||!link(S.settings.webhook)||btn.disabled)return;
  btn.disabled=true;btn.textContent='Sending';
  try{const r=await fetch(S.settings.webhook,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+S.settings.secret},body:JSON.stringify({leadId:l.id,businessName:l.name,channel:l.channel,to:'+'+e164(l.phone),message:m,previewUrl:l.previewUrl}),signal:AbortSignal.timeout(20000)});
    if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.error||'Webhook returned '+r.status)}markSent(l,`Accepted for sending to ${l.name}`)}
  catch(e){btn.disabled=false;btn.textContent='Approve & Send';toast(e.name==='TimeoutError'?'No answer after 20 seconds. Check Twilio before you resend, it may have gone out.':'Not confirmed: '+e.message,0,1)}
}

/* ---------- settings ---------- */
function settings(){const s=S.settings,f=(k,l,t,h,c='c6')=>`<div class="f ${c}"><label for="s-${k}">${l}</label><input id="s-${k}" name="${k}" type="${t}" value="${H(s[k])}" autocomplete="off" ${t==='number'?'step="0.01" min="0"':''}>${h?`<small>${h}</small>`:''}</div>`;
  return`<div class="hd"><div><h1>Settings</h1><p>Saved only in this browser, never on GitHub. It does not follow you to your phone or another computer.</p></div></div><section class="panel"><form id="sf" class="grid">
  ${f('me','Your first name','text','Used in your messages.')}${f('paypal','PayPal payment link','url','PayPal.Me or invoice link.')}${f('feePct','PayPal fee %','number','Check the rate on the PayPal account.')}${f('feeFixed','PayPal fixed fee ($)','number')}
  ${f('googleKey','Google Places API key','password','Turns on real search in Lead finder. In Google Cloud, limit this key to Places API (New) and to this page: '+H(location.origin)+'/*','c12')}${f('webhook','Optional: Twilio webhook URL','url','You do not need this. Calling, texting and WhatsApp work without it.')}${f('secret','Optional: webhook secret','password','The same random text you set as WEBHOOK_SECRET in Twilio. Never put your Twilio auth token here.')}
  <div class="c12"><button class="b go">Save settings</button></div></form></section>
  <section class="panel"><h2>Your data</h2><p class="sub">Clearing browser data deletes everything here, so save a backup now and then. Backups hold your real clients only and leave out your keys.</p><div class="row" style="margin-top:16px"><button class="b line" data-act="backup">Save backup</button><button class="b line" data-act="restore">Restore backup</button><button class="b line" data-act="cleardemo">Reset demo data</button></div><input type="file" id="rf" accept=".json,application/json" hidden></section>`}
function restore(file){file.text().then(t=>{const j=JSON.parse(t);if(!Array.isArray(j.leads)||!j.leads.every(l=>l&&typeof l.name==='string'&&TRADES[l.trade]&&STAGES[l.stage]&&Array.isArray(l.payments||[])))throw 0;
  ask({title:'Replace everything with this backup?',text:`${j.leads.filter(l=>!l.demo).length} real leads in the file will replace the ${S.leads.filter(l=>!l.demo).length} here.`,ok:'Replace',danger:1,onOk:()=>{commit('Backup restored',()=>{S.settings.ws='real';S.settings.backedUp=true;S.leads=[...S.leads.filter(l=>l.demo),...j.leads.filter(l=>!l.demo).map(l=>{const n=fill(l);for(const k in blankResearch())if(typeof n.research[k]!==typeof blankResearch()[k])n.research[k]=blankResearch()[k];n.id=/^[a-z0-9]+$/i.test(n.id)?n.id:uid();for(const k of['fee','retainer','domainCost','domainYears','stage'])n[k]=+n[k]||0;n.registrar=REG[n.registrar]?n.registrar:'Cloudflare';n.payments=n.payments.map(p=>({id:/^[a-z0-9]+$/i.test(p.id)?p.id:uid(),type:p.type==='monthly'?'monthly':'initial',amount:+p.amount||0,fee:+p.fee||0,moved:+p.moved||0,paid:String(p.paid||isoDay()),settled:String(p.settled||''),movedOn:String(p.movedOn||'')}));return n})]})}})}).catch(()=>toast('That file is not a backup from this app.',0,1))}

/* ---------- render + events ---------- */
const TABS=[['overview','Overview'],['finder','Lead finder'],['research','Research'],['generator','Site generator'],['outreach','Outreach'],['settings','Settings']];
const VIEW={overview,finder,research,generator,outreach,settings};
function render(){
  const sx=$('.tw')?.scrollLeft||0,st=$('.stages')?.scrollLeft||0,was=$('main').dataset.tab;
  synced=new Date();const nOut=mine().filter(l=>l.stage===1&&!l.dnc).length,nRes=mine().filter(l=>l.stage===0&&!l.skip&&!l.dnc).length;
  $('.ws').innerHTML=`<button data-act="ws" data-v="real" aria-pressed="${!isDemo()}">Real clients</button><button class="dm" data-act="ws" data-v="demo" aria-pressed="${isDemo()}">Demo</button>`;
  $('.tabs').innerHTML=TABS.map(([k,n])=>`<button role="tab" data-act="tab" data-v="${k}" aria-selected="${tab===k}">${n}${k==='outreach'&&nOut?`<span class="n">${nOut}</span>`:k==='research'&&nRes?`<span class="n">${nRes}</span>`:''}</button>`).join('');
  $('main').innerHTML=(isDemo()&&tab!=='settings'?'<div class="demo"><span>Demo mode. These clients and totals are made up and kept apart from your real ones.</span><div class="row"><button class="b sm" data-act="cleardemo">Reset demo</button><button class="b sm go" data-act="ws" data-v="real">Go to real clients</button></div></div>':'')+(!isDemo()&&!S.settings.backedUp&&mine().length?'<div class="demo" role="status"><span>You have your first real lead. It is saved only in this browser, so download a copy once you finish entering it.</span><button class="b sm go" data-act="firstbackup">Download backup + CSV</button></div>':'')+VIEW[tab]();
  $('main').dataset.tab=tab;if(was===tab){if($('.tw'))$('.tw').scrollLeft=sx;if($('.stages'))$('.stages').scrollLeft=st}else scrollTo(0,0);
  if(tab==='generator')preview(1);
}
const found=k=>(find.res||[]).find(r=>r.key===k);
const ACT={
  tab:b=>{tab=b.dataset.v;render()},undo:()=>{if(undo){S.leads=JSON.parse(undo);undo=null;save();render();toast('Undone')}},
  add:()=>edit(),edit:(b,l)=>edit(l),del:(b,l)=>del(l),next:(b,l)=>advance(l),csv,
  stage:b=>{stageF=stageF===+b.dataset.i?null:+b.dataset.i;render()},allstages:()=>{stageF=null;render()},
  monthly:(b,l)=>logMonthly(l),psettle:(b,l)=>settle(l,l.payments.find(p=>p.id===b.dataset.p)),pmove:(b,l)=>move(l,l.payments.find(p=>p.id===b.dataset.p)),
  remind:(b,l)=>copy(`Hey, ${S.settings.me||'it\'s your web person'} here. The ${usd(l.retainer).replace('.00','')} for ${l.name}'s site is due ${nice(l.nextBill)}. You can pay here: ${S.settings.paypal||'[PayPal link]'}. Need anything changed on the site? Let me know.`,S.settings.paypal?'Reminder copied':'Copied, but add your PayPal link in Settings'),
  cleardemo:()=>ask({title:'Reset demo data?',text:'Puts the made-up clients back how they started. Your real clients are not touched.',ok:'Reset demo',onOk:()=>{commit('Demo reset',()=>S.leads=[...S.leads.filter(l=>!l.demo),...demoLeads()])}}),
  ws:b=>{S.settings.ws=b.dataset.v;stageF=null;q='';genId=resId=null;Object.assign(find,{res:null,token:'',err:''});save();render()},refresh:()=>sync(true),
  siteis:(b,l)=>{l.research.site=b.dataset.v;save();render()},domains:(b,l)=>checkDomains(l),details:(b,l)=>{b.disabled=true;b.textContent='Loading';loadDetails(l).finally(()=>{if(b.isConnected){b.disabled=false;b.textContent='Load Google details'}})},
  buildsite:(b,l)=>build(l),skip:(b,l)=>commit(`${l.name} skipped`,()=>l.skip=true),unskip:(b,l)=>commit(`${l.name} reopened`,()=>l.skip=false),
  more:()=>runFind(true),savelead:b=>{const r=found(b.dataset.key);commit(`${r.name} saved to pipeline`,()=>addFound(r))},spec:b=>{const l=addFound(found(b.dataset.key));l.skip=false;save();if(l.stage>0){genId=l.id;tab='generator';render()}else canBuild(l)?build(l):openResearch(l)},
  dlsite:()=>{const l=L(genId);dl('index.html',generateSite(l),'text/html')},dllive:()=>{const l=L(genId);if(!liveBlock(l))dl('index.html',generateSite(l,{live:true}),'text/html')},
  full:()=>{const w=URL.createObjectURL(new Blob([`<!DOCTYPE html><title>Preview</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style><iframe sandbox="allow-scripts allow-forms" srcdoc="${H(generateSite(L(genId)))}"></iframe>`],{type:'text/html;charset=utf-8'}));open(w,'_blank');setTimeout(()=>URL.revokeObjectURL(w),60000)},
  resetsite:()=>commit('Text reset',()=>{L(genId).site={}}),
  dev:b=>{dev=b.dataset.v;$$('.bar .seg button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===dev));fit()},
  chan:(b,l)=>{l.channel=b.dataset.v;save();render()},shuffle:(b,l)=>{l.msg='';l.variant=(l.variant+1)%3;save();render()},
  send:(b,l)=>send(l,b),copy:(b,l)=>{const x=block(l);if(x&&!/phone/.test(x))return toast(x,0,1);copy(msgOf(l),'Message copied')},
  call:(b,l)=>{if(fake(l))return;if(e164(l.phone).length<11)return toast('This lead needs a full phone number.',0,1);location.href='tel:+'+e164(l.phone)},
  wa:(b,l)=>{if(fake(l))return;const x=block(l);if(x)return toast(x,0,1);open(`https://wa.me/${e164(l.phone)}?text=${encodeURIComponent(msgOf(l))}`,'_blank','noopener')},
  smsapp:(b,l)=>{if(fake(l))return;const x=block(l);if(x)return toast(x,0,1);location.href=`sms:+${e164(l.phone)}?&body=${encodeURIComponent(msgOf(l))}`},
  sent:(b,l)=>markSent(l),dnc:(b,l)=>commit(`${l.name} will not be contacted again`,()=>{l.dnc=true;l.follow=''}),
  backup:()=>{dl('agency-backup-'+isoDay()+'.json',JSON.stringify({leads:S.leads.filter(l=>!l.demo)},null,1),'application/json');S.settings.backedUp=true;save();render()},
  firstbackup:()=>{csv();ACT.backup();toast('Backup and CSV downloaded. Keep them somewhere safe.')},restore:()=>$('#rf').click()
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&!b.disabled)ACT[b.dataset.act](b,b.dataset.id&&L(b.dataset.id))});
document.addEventListener('submit',e=>{if(e.target.id==='ff'){e.preventDefault();runFind()}if(e.target.id==='sf'){e.preventDefault();const v=Object.fromEntries(new FormData(e.target));for(const k of['paypal','webhook'])if(v[k]&&!link(v[k]))return toast('Links must start with https://',0,1);for(const k in v)S.settings[k]=k.startsWith('fee')?Math.max(0,+v[k]||0):v[k].trim();find.res=null;find.token='';save();toast('Settings saved')}});
document.addEventListener('input',e=>{const t=e.target,d=t.dataset;
  if(t.id==='q'){q=t.value;const p=t.selectionStart;render();const n=$('#q');n.focus();n.setSelectionRange(p,p)}
  if(tab==='research'&&(d.res||d.lead)){const l=L(resId);if(d.res)l.research[d.res]=t.type==='checkbox'?t.checked:t.value;else{l[d.lead]=t.value;if(d.lead==='phone'){l.research.phoneOk=false;$('#r-phoneOk').checked=false}}l.msg='';save();$('#gate').innerHTML=gate(l);return}
  if(d.site||d.lead){const l=L(genId);if(d.site)l.site={...l.site,[d.site]:t.type==='checkbox'?t.checked:t.value};else{l[d.lead]=t.value.trim();l.msg=''}save();preview();const x=liveBlock(l);$('#lb').textContent=x||'Ready. This version has no preview banner and a working contact form on Netlify.';$('#lbtn').disabled=!!x}
  if(d.msg){const l=L(d.msg),c=t.closest('[data-card]');l.msg=t.value;save();const b=block(l,t.value);$('[data-count]',c).textContent=t.value.length+' characters';const n=$('[data-block]',c);n.textContent=b;n.hidden=!b;const sb=$('[data-act=send]',c);if(sb)sb.disabled=!!b||l.demo}});
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;
  if(d.inl){const l=L(d.id),v=round2(t.value);if(t.value===''||v<0){t.value=l[d.inl];return toast('Enter 0 or more.',0,1)}commit('Saved',()=>{l[d.inl]=v;l.msg=''})}
  if(t.id==='fn'){find.none=t.checked;render()}if(t.id==='gl'){genId=t.value;render()}if(t.id==='rl'){resId=t.value;render()}if(t.id==='tick'){S.settings.tick=+t.value;save();tick();toast(+t.value?'Auto refresh is on':'Auto refresh is off')}
  if(d.url){const u=t.value.trim();if(u&&!link(u))return toast('The link must start with https://',0,1);const l=L(d.url);l.previewUrl=u;l.msg='';save();render()}
  if(t.id==='rf'&&t.files[0]){restore(t.files[0]);t.value=''}});
save();render();tick();
