/* ---------- helpers ---------- */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)], H=escHtml;
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const round2=n=>Math.round((+n||0)*100)/100;
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const isoDay=(off=0)=>{const d=new Date();d.setDate(d.getDate()+off);return ymd(d)};
const addMonths=(iso,n)=>{const[y,m,d]=iso.split('-').map(Number);const last=new Date(y,m+n,0).getDate();return ymd(new Date(y,m-1+n,Math.min(d,last)))};
const usd=n=>(n<0?'-':'')+'$'+Math.abs(+n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const flat=n=>usd(n).replace('.00','');
const nice=iso=>iso?new Date(iso+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}):'';
const slug=s=>String(s).toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const estFee=(a,s=S.settings)=>a>0?round2(a*s.feePct/100+(+s.feeFixed||0)):0;
const link=u=>/^https?:\/\//i.test(u||'')?u:'';
const domainName=s=>String(s||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/.*$/,'');
const e164=p=>{const d=String(p||'').replace(/\D/g,'');return String(p).trim().startsWith('+')?d:d.length===10?'1'+d:d};
const town=l=>(l.city||'town').split(',')[0];

/* 0 research, 1 ready to contact, 2 contacted, 3 paid, 4 monthly client */
const STEPS=['To research','Ready to contact','Contacted','Paid, needs .com','Monthly clients'];
const REG={Cloudflare:{cost:11.17,url:()=>'https://dash.cloudflare.com/?to=/:account/domains/register'},Porkbun:{cost:11.81,url:d=>'https://porkbun.com/checkout/search?q='+encodeURIComponent(d)}};
const blankResearch=()=>({site:'',siteUrl:'',google:false,listing:false,override:false,overrideNote:'',services:'',themes:'',noReviews:false,hours:'',accent:'',rating:'',count:'',years:'',yearsSrc:'',cred:'',credSrc:'',warranty:'',warrantySrc:'',honest:false,doneAt:''});
const blankLead=()=>({v:2,id:uid(),name:'',trade:'roofing',city:'',hoods:'',address:'',phone:'',email:'',stage:0,source:'manual',placeId:'',osmId:'',fee:200,retainer:50,payments:[],previewUrl:'',domain:'',registrar:'Cloudflare',domainCost:11.17,domainDate:'',domainYears:1,renewal:'',nextBill:'',follow:'',notes:'',dnc:false,canceled:false,msg:'',kind:'follow',sentAt:'',site:null,skip:false,layout:'',pick:'',built:0,research:blankResearch()});

/* ---------- saved data ---------- */
const KEY='lwaos.v1', DEF={me:'',googleKey:'',osmUrl:'',paypal:'',feePct:2.99,feeFixed:.49,backedUp:false,fed:[]};
let S={leads:[],settings:{...DEF}}, undo=null, raw=null;
/* older records had ten stages; the money details on each payment carry over as they were */
function upgrade(l){
  if(l.v===2)return l;const n={...l,v:2,stage:[0,1,2,2,2,3,4,4,4,4][l.stage]??0},p=(l.payments||[]).find(p=>p.type==='initial');
  if(n.stage===4&&!n.nextBill&&p)n.nextBill=addMonths(p.paid,1);return n;
}
const fill=l=>{const n={...blankLead(),...upgrade(l),research:{...blankResearch(),...l.research}};delete n.demo;return n};
const real=a=>a.filter(l=>!l.demo).map(fill); // drops leftover sample clients from older versions
function pull(){let r;try{r=localStorage.getItem(KEY)}catch(e){return false}if(!r||r===raw)return false;try{const j=JSON.parse(r);if(!Array.isArray(j.leads))return false;const s={...DEF};for(const k in DEF)if(j.settings&&k in j.settings)s[k]=j.settings[k];if(!Array.isArray(s.fed))s.fed=[];S={leads:real(j.leads),settings:s};raw=r;return true}catch(e){return false}}
const save=()=>{try{raw=JSON.stringify(S);localStorage.setItem(KEY,raw)}catch(e){toast('Could not save. Browser storage is full or blocked.')}};
function commit(msg,fn){const before=JSON.stringify(S.leads);fn();save();render();undo=before;if(msg)toast(msg,1)}
let tt;function toast(m,canUndo){const t=$('#toast');t.innerHTML=`<span>${H(m)}</span>${canUndo?'<button data-act="undo">Undo</button>':''}`;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,canUndo?8000:5000)}
function sync(){if(!pull())return;ensureLayouts();const d=$('#dlg');if(d.open){d.close();toast('Updated in another tab. Open that window again.')}render()}
addEventListener('storage',e=>{if(e.key===KEY)sync()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){sync();loadFeed()}});
const L=id=>S.leads.find(l=>l.id===id);
const giveLayout=l=>{if(!l.built)l.built=1+Math.max(0,...S.leads.map(x=>x.built||0));if(!LAYOUTS[l.layout])l.layout=autoLayout(l,S.leads)};
const ensureLayouts=()=>[...S.leads].reverse().filter(l=>l.stage>0&&!(l.built&&LAYOUTS[l.layout])).sort((a,b)=>(a.built||1e9)-(b.built||1e9)).forEach(giveLayout);
let tab='board',stepF=null,q='',genId=null,resId=null,dev='desktop',find={trade:'roofing',city:'',radius:10,none:true,src:'',res:null,token:'',busy:false};

/* ---------- money ---------- */
const net=p=>round2(p.amount-p.fee), initial=l=>l.payments.find(p=>p.type==='initial');
const active=l=>l.stage===4&&!l.canceled, bought=l=>!!l.domainDate, due=l=>active(l)&&l.nextBill&&l.nextBill<=isoDay();
function totals(){const t={gross:0,fees:0,paypal:0,bank:0,rh:0,dom:0,mrr:0,act:0};
  for(const l of S.leads){for(const p of l.payments){t.gross+=p.amount;t.fees+=p.fee;if(p.settled)t.bank+=net(p)-p.moved;else t.paypal+=net(p);t.rh+=p.moved}if(bought(l))t.dom+=l.domainCost*l.domainYears;if(active(l)){t.mrr+=+l.retainer;t.act++}}
  t.profit=t.gross-t.fees-t.dom;return t}

/* ---------- dialog ---------- */
function ask({title,text='',fields=[],ok='Save',wide,extra='',onOk}){
  const d=$('#dlg');d.className=wide?'wide':'';
  d.innerHTML=`<form method="dialog" novalidate><h2 id="dt">${H(title)}</h2><p>${H(text)}</p><div class="grid">${fields.map(field).join('')}</div>${extra}<p class="note" id="derr" role="alert" hidden style="margin-top:16px"></p><div class="foot"><button type="button" class="b" data-x>Cancel</button><button class="b go">${H(ok)}</button></div></form>`;
  d.setAttribute('aria-labelledby','dt');$('[data-x]',d).onclick=()=>d.close();
  const err=m=>{const x=$('#derr',d);x.textContent=m;x.hidden=false};
  $('form',d).onsubmit=e=>{e.preventDefault();const v={};for(const f of fields){if(f.h)continue;const el=$('#d-'+f.k,d);v[f.k]=f.type==='checkbox'?el.checked:f.type==='number'?round2(el.value):el.value.trim();
      const bad=f.req&&!v[f.k]?`${f.label} is required.`:f.type==='number'&&!el.disabled&&(el.value===''||v[f.k]<0)?`${f.label} must be 0 or more.`:'';if(bad){err(bad);el.focus();return}}
    const m=onOk(v);if(m){err(m);return}d.close()};
  d.showModal();return d}
function field(f){if(f.h)return`<h3>${H(f.h)}</h3>`;const id='d-'+f.k,a=`id="${id}" ${f.dis?'disabled':''}`,v=f.v??'';
  if(f.type==='checkbox')return`<div class="ck ${f.c||'c12'}"><input type="checkbox" ${a} ${v?'checked':''}><label for="${id}">${H(f.label)}</label></div>`;
  const inp=f.type==='select'?`<select ${a}>${f.opts.map(o=>`<option value="${H(o[0])}" ${String(o[0])===String(v)?'selected':''}>${H(o[1])}</option>`).join('')}</select>`:f.type==='area'?`<textarea ${a}>${H(v)}</textarea>`:`<input type="${f.type||'text'}" ${a} value="${H(v)}" ${f.type==='number'?'step="0.01" min="0"':''} placeholder="${H(f.ph||'')}">`;
  return`<div class="f ${f.c||'c12'}"><label for="${id}">${H(f.label)}</label>${inp}${f.hint?`<small>${H(f.hint)}</small>`:''}</div>`}

/* ---------- research gate: no site gets built until all five pass ---------- */
function checks(l){const r=l.research,ph=e164(l.phone).length>=11,noSrc=['years','cred','warranty'].some(k=>r[k].trim()&&!r[k+'Src'].trim());
  const site=!r.google?'Search Google for them':!r.listing?'Open their Google listing':!r.site?'Pick what you found':r.site==='has'&&!(r.override&&r.overrideNote.trim().length>=15&&link(r.siteUrl))?'They have a site: skip, or explain the redesign':'';
  return[[site||'Website checked',!site],['2 or more real services',lines(r.services).length>=2],[ph?'Area they cover':'Phone and area',ph&&!!l.hoods.trim()],['2 review themes, or no reviews',r.noReviews||lines(r.themes).length>=2],[noSrc?'Say where each fact came from':'Nothing made up',!noSrc&&r.honest]]}
const canBuild=l=>!l.skip&&!l.dnc&&checks(l).every(c=>c[1]);
function openResearch(l){resId=l.id;tab='research';render()}
function build(l){if(l.stage===0&&!canBuild(l)){openResearch(l);return toast('Finish the research first.')}if(l.stage===0)commit(null,()=>{l.stage=1;l.research.doneAt=isoDay();l.site=l.site||{};giveLayout(l)});genId=l.id;tab='site';render()}

/* ---------- moving a client forward ---------- */
const NEXT=['Research','Contact','Mark paid','Buy the .com','Log payment'];
const nextName=l=>l.stage===0&&canBuild(l)?'Build site':NEXT[l.stage];
function advance(l){[()=>build(l),()=>{tab='contact';render()},()=>markPaid(l),()=>buyDomain(l),()=>logMonthly(l)][l.stage]()}
const addPay=(l,type,v)=>l.payments.push({id:uid(),type,amount:v.amount,fee:v.fee,paid:v.date,settled:'',movedOn:'',moved:0});
const badPay=v=>v.amount<=0?'Amount must be more than 0.':v.fee>v.amount?'The fee cannot be bigger than the payment.':'';
const payFields=a=>[{k:'amount',label:'Amount',type:'number',v:a,c:'c4'},{k:'fee',label:'PayPal fee',type:'number',v:estFee(a),c:'c4'},{k:'date',label:'Date',type:'date',v:isoDay(),req:1,c:'c4'}];
function markPaid(l){if(!l.stage)return openResearch(l);ask({title:`${l.name} paid`,text:'Only save this once the money shows in PayPal. The fee is an estimate, so copy the real one.',ok:'Save payment',fields:payFields(l.fee),onOk:v=>badPay(v)||commit(`${usd(v.amount)} saved`,()=>{l.fee=v.amount;addPay(l,'initial',v);l.stage=3})})}
function logMonthly(l){ask({title:`${l.name} monthly payment`,ok:'Save payment',fields:payFields(l.retainer),onOk:v=>badPay(v)||commit(`${usd(v.amount)} saved`,()=>{addPay(l,'monthly',v);l.nextBill=addMonths(l.nextBill||v.date,1)})})}
function buyDomain(l){
  if(!initial(l))return toast('Locked until the setup payment is saved.');
  const d=ask({title:'Buy the .com',text:`Buy it, connect it, then save it here. Monthly billing starts ${nice(addMonths(initial(l).paid,1))}.`,ok:'It is live',
    fields:[{k:'domain',label:'Domain',v:l.domain||slug(l.name).replace(/-/g,'')+'.com',req:1,c:'c6'},{k:'registrar',label:'Where',type:'select',v:l.registrar,opts:[['Cloudflare','Cloudflare (~$11.17/yr)'],['Porkbun','Porkbun (~$11.81/yr)']],c:'c6'},{k:'cost',label:'What you paid',type:'number',v:REG[l.registrar].cost,c:'c6'},{k:'date',label:'Date',type:'date',v:isoDay(),req:1,c:'c6'},{k:'ok',label:'I opened it and it shows the live site',type:'checkbox'}],
    extra:`<div class="row" style="margin-top:16px"><a class="b sm" id="reg" target="_blank" rel="noopener">Open registrar</a><a class="b sm" href="https://app.netlify.com/" target="_blank" rel="noopener">Open Netlify</a></div>`,
    onOk:v=>{const n=domainName(v.domain);if(!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(n))return'That does not look like a domain.';if(!v.ok)return'Open the domain, check it works, then tick the box.';
      commit(`${n} is live`,()=>Object.assign(l,{domain:n,registrar:v.registrar,domainCost:v.cost,domainDate:v.date,domainYears:1,renewal:addMonths(v.date,12),nextBill:addMonths(initial(l).paid,1),stage:4,canceled:false}))}});
  const go=()=>$('#reg',d).href=REG[$('#d-registrar',d).value].url(domainName($('#d-domain',d).value));go();
  $('#d-registrar',d).onchange=e=>{$('#d-cost',d).value=REG[e.target.value].cost;go()};$('#d-domain',d).oninput=go}
function settle(l,p){commit(`${usd(net(p))} is in the bank`,()=>p.settled=isoDay()<p.paid?p.paid:isoDay())}
function move(l,p){ask({title:'Moved to Robinhood',text:`Make the transfer yourself first. This only records it. Up to ${usd(net(p))} from this payment.`,ok:'Save',fields:[{k:'amt',label:'Amount moved',type:'number',v:net(p),c:'c6'},{k:'date',label:'Date',type:'date',v:isoDay(),req:1,c:'c6'}],onOk:v=>v.amt<=0||v.amt>net(p)?`Enter an amount up to ${usd(net(p))}.`:v.date<p.settled?'It cannot move before it reached the bank.':commit(`${usd(v.amt)} moved`,()=>{p.moved=v.amt;p.movedOn=v.date})})}
function stepBack(l){const s=l.stage;if(s===4)Object.assign(l,{domainDate:'',renewal:'',nextBill:''});if(s===3)l.payments=l.payments.filter(p=>p.type!=='initial');if(s===2)l.sentAt='';if(s)l.stage--}
function edit(l){
  const isNew=!l;l=l||blankLead();const p=initial(l),B=bought(l);
  const d=ask({title:isNew?'Add a business':l.name,wide:1,ok:isNew?'Add and research':'Save',fields:[
    {k:'name',label:'Business name',v:l.name,req:1,c:'c6'},{k:'trade',label:'Trade',type:'select',v:l.trade,opts:Object.entries(TRADES).map(([k,t])=>[k,t.label]),c:'c6'},{k:'city',label:'City',v:l.city,req:1,c:'c4',ph:'Austin, TX'},{k:'phone',label:'Phone',type:'tel',v:l.phone,c:'c4'},{k:'email',label:'Email',type:'email',v:l.email,c:'c4'},
    ...(isNew?[]:[{k:'address',label:'Address',v:l.address,c:'c6'},{k:'hoods',label:'Areas they cover',v:l.hoods,c:'c6'},
    {h:'Money'},{k:'fee',label:'Setup price',type:'number',v:l.fee,c:'c3',dis:!!p},{k:'retainer',label:'Monthly price',type:'number',v:l.retainer,c:'c3'},{k:'paid',label:'Setup paid on',type:'date',v:p?.paid,c:'c3',dis:!p},{k:'nextBill',label:'Next bill',type:'date',v:l.nextBill,c:'c3',dis:l.stage!==4},
    {h:'Website'},{k:'previewUrl',label:'Free preview link',type:'url',v:l.previewUrl,c:'c6',ph:'https://name.netlify.app'},{k:'domain',label:'Custom .com',v:l.domain,c:'c6',dis:!B,hint:B?'':'Unlocks after they pay.'},...(B?[{k:'registrar',label:'Bought at',type:'select',v:l.registrar,opts:[['Cloudflare','Cloudflare'],['Porkbun','Porkbun']],c:'c4'},{k:'domainCost',label:'Cost per year',type:'number',v:l.domainCost,c:'c4'},{k:'renewal',label:'Renews on',type:'date',v:l.renewal,c:'c4'}]:[]),
    {h:'Notes'},{k:'follow',label:'Follow up on',type:'date',v:l.follow,c:'c4'},{k:'notes',label:'Notes',type:'area',v:l.notes,c:'c8'},{k:'dnc',label:'Do not contact',type:'checkbox',v:l.dnc,c:'c6'},...(l.stage===4?[{k:'canceled',label:'Canceled their monthly plan',type:'checkbox',v:l.canceled,c:'c6'}]:[])])],
    extra:isNew?'':`<div class="row" style="margin-top:20px">${l.stage?'<button type="button" class="b sm" data-back>Go back one step</button>':''}${B?'<button type="button" class="b sm" data-renew>Log .com renewal</button>':''}<button type="button" class="b sm" data-del>Delete</button></div>`,
    onOk:v=>{if(v.previewUrl&&!link(v.previewUrl))return'The preview link must start with https://';if(p&&!v.paid)return'Add the date they paid.';if(p?.settled&&p.settled<v.paid)return'They cannot pay after the money reached the bank.';
      commit(isNew?null:'Saved',()=>{const{paid,...rest}=v;if(rest.name!==l.name||rest.city!==l.city)l.msg='';if('domain'in rest)rest.domain=domainName(rest.domain);Object.assign(l,rest);if(p)p.paid=paid;if(isNew){S.leads.unshift(l);resId=l.id;tab='research'}})}});
  const on=(s,f)=>{const b=$(s,d);if(b)b.onclick=()=>{d.close();f()}};
  on('[data-back]',()=>commit(`Moved back to ${STEPS[l.stage-1]}`,()=>stepBack(l)));on('[data-renew]',()=>commit('Renewal saved',()=>{l.domainYears++;l.renewal=addMonths(l.renewal||isoDay(),12)}));
  on('[data-del]',()=>ask({title:`Delete ${l.name}?`,text:l.payments.length?'Their payments come out of your totals too.':'This removes the business and its site.',ok:'Delete',onOk:()=>{commit(`${l.name} deleted`,()=>S.leads=S.leads.filter(x=>x!==l))}}))}

/* ---------- board ---------- */
const searchable=l=>[l.name,l.city,TRADES[l.trade].label,l.notes].join(' ').toLowerCase();
function board(){
  const t=totals(),c=STEPS.map((_,i)=>S.leads.filter(l=>l.stage===i&&!l.skip).length),today=isoDay();
  const rows=S.leads.filter(l=>(stepF===null?(!l.skip||q):l.stage===stepF&&!l.skip)&&(!q||searchable(l).includes(q.toLowerCase()))).sort((a,b)=>due(b)-due(a)||b.stage-a.stage);
  const pays=S.leads.flatMap(l=>l.payments.map(p=>({l,p}))).sort((a,b)=>b.p.paid.localeCompare(a.p.paid)),todo=pays.filter(({p})=>!p.settled||!p.moved);
  const pr=({l,p})=>`<tr><td><b>${H(l.name)}</b><small>${p.type==='initial'?'Setup':'Monthly'}, paid ${nice(p.paid)}</small></td><td>${usd(net(p))}<small>after ${usd(p.fee)} fee</small></td><td>${!p.settled?`<button class="b sm" data-act="settle" data-id="${l.id}" data-p="${H(p.id)}">It reached the bank</button>`:`<button class="b sm" data-act="move" data-id="${l.id}" data-p="${H(p.id)}">${p.moved?`${usd(p.moved)} in Robinhood`:'Moved to Robinhood'}</button>`}</td></tr>`;
  const when=l=>l.stage===4&&!l.canceled?`<span class="${due(l)?'tag k':''}">${due(l)?'Payment due':'Next bill'} ${nice(l.nextBill)}</span>`:l.follow?`<span class="${l.follow<=today?'tag k':''}">Follow up ${nice(l.follow)}</span>`:'';
  return`<div class="hd"><h1>Board</h1><button class="b go" data-act="add">Add a business</button></div>
  <section class="money" aria-label="Money"><div><span class="mono">Money in</span><div class="v">${usd(t.gross)}</div><small>Everything clients paid</small></div><div><span class="mono">Every month</span><div class="v">${usd(t.mrr)}</div><small>${t.act} monthly client${t.act===1?'':'s'}</small></div><div><span class="mono">Profit</span><div class="v">${usd(t.profit)}</div><small>After ${usd(t.fees)} fees and ${usd(t.dom)} domains</small></div></section>
  <div class="where"><span>In PayPal<b>${usd(t.paypal)}</b></span><span aria-hidden="true">→</span><span>In the bank<b>${usd(t.bank)}</b></span><span aria-hidden="true">→</span><span>In Robinhood<b>${usd(t.rh)}</b></span></div>
  <div class="steps" role="group" aria-label="Filter by step">${STEPS.map((s,i)=>`<button data-act="step" data-i="${i}" aria-pressed="${stepF===i}">${s}<b>${c[i]}</b></button>`).join('')}</div>
  <section class="panel"><div class="between"><h2>${stepF===null?'All businesses':STEPS[stepF]}</h2>${S.leads.length>5||q?`<input id="q" type="search" aria-label="Search" placeholder="Search" value="${H(q)}" style="width:220px">`:''}</div>
  ${rows.length?`<div class="tw"><table class="cards"><thead><tr><th>Business</th><th>Step</th><th>Price</th><th>Coming up</th><th>Do next</th></tr></thead><tbody>${rows.map(l=>`<tr><td><button class="name" data-act="edit" data-id="${l.id}">${H(l.name)}</button><small>${H(TRADES[l.trade].label)}, ${H(l.city)}</small></td><td>${l.dnc?'Do not contact':l.canceled?'Canceled':l.skip?'Skipped':STEPS[l.stage].replace('Monthly clients','Monthly client')}</td><td>${flat(l.fee)} + ${flat(l.retainer)}/mo</td><td>${when(l)}</td><td>${l.skip?`<button class="b sm" data-act="unskip" data-id="${l.id}">Reopen</button>`:l.dnc||l.canceled?'':`${due(l)?`<button class="txt" data-act="remind" data-id="${l.id}">Copy reminder</button> `:''}<button class="b sm go" data-act="next" data-id="${l.id}">${nextName(l)}</button>`}</td></tr>`).join('')}</tbody></table></div>`:`<div class="empty">${S.leads.length?'Nothing here.':'No businesses yet.'}${S.leads.length?'':'<br><button class="b go" data-act="tab" data-v="find">Find your first one</button>'}</div>`}</section>
  ${pays.length?`<section class="panel"><h2>Money to move</h2>${todo.length?`<div class="tw"><table class="cards"><tbody>${todo.map(pr).join('')}</tbody></table></div>`:'<p class="sub">All caught up.</p>'}<details class="more"><summary>All payments (${pays.length})</summary><div class="tw"><table class="cards"><tbody>${pays.map(pr).join('')}</tbody></table></div></details></section>`:''}`}

/* ---------- finding leads ---------- */
const Places={
  async get(url,o){const r=await fetch('https://places.googleapis.com/v1/'+url,o);const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error?.message||'Google returned error '+r.status);return j},
  text(body,mask){return this.get('places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':S.settings.googleKey,'X-Goog-FieldMask':mask},body:JSON.stringify(body)})},
  details(id){return this.get('places/'+encodeURIComponent(id),{headers:{'X-Goog-Api-Key':S.settings.googleKey,'X-Goog-FieldMask':'nationalPhoneNumber,websiteUri,regularOpeningHours.weekdayDescriptions,rating,userRatingCount,reviews'}})},
  async search(f,token){
    if(!f.center){const g=await this.text({textQuery:f.city,pageSize:1},'places.location');f.center=g.places?.[0]?.location;if(!f.center)throw new Error('Google could not find that city.')}
    const body={textQuery:`${TRADES[f.trade].noun} in ${f.city}`,pageSize:20,locationBias:{circle:{center:f.center,radius:Math.min(50000,f.radius*1609.34)}}};if(token)body.pageToken=token;
    const j=await this.text(body,'nextPageToken,'+['id','displayName','formattedAddress','nationalPhoneNumber','websiteUri','googleMapsUri','rating','userRatingCount','location','businessStatus'].map(x=>'places.'+x).join(','));
    return{token:j.nextPageToken||'',list:(j.places||[]).filter(p=>!p.businessStatus||p.businessStatus==='OPERATIONAL').map(p=>({key:'g:'+p.id,placeId:p.id,name:p.displayName?.text||'Unnamed',trade:f.trade,city:f.city,address:p.formattedAddress||'',phone:p.nationalPhoneNumber||'',website:p.websiteUri||'',rating:p.rating,count:p.userRatingCount||0,maps:p.googleMapsUri||'',dist:miles(f.center,p.location)})).filter(p=>p.dist<=f.radius)}}
};
const miles=(a,b)=>{if(!a||!b)return 0;const r=x=>x*Math.PI/180,h=Math.sin(r(b.latitude-a.latitude)/2)**2+Math.cos(r(a.latitude))*Math.cos(r(b.latitude))*Math.sin(r(b.longitude-a.longitude)/2)**2;return 7917.5*Math.asin(Math.sqrt(h))};
const osmUrl=id=>{const m=/^([nwr])(\d+)$/.exec(id);return m?`https://www.openstreetmap.org/${{n:'node',w:'way',r:'relation'}[m[1]]}/${m[2]}`:''};
const osmRow=(f,r)=>({key:'o:'+r.id,osmId:r.id,name:r.name,trade:f.trade,city:f.city,address:r.address||'',phone:r.phone||'',website:link(r.website),social:link(r.social),maps:osmUrl(r.id),dist:+r.distance||0});
/* your own lookup service: local/lookup.py */
const Local={
  async get(path,base=S.settings.osmUrl){let r;try{r=await fetch(base+path,{credentials:'omit',signal:AbortSignal.timeout(15000)})}catch(e){throw new Error('Could not reach your local lookup. Start it on this computer, use Chrome, and allow local network access if it asks.')}const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'The local lookup returned error '+r.status);return j},
  async search(f){const j=await this.get('/search?'+new URLSearchParams({city:f.city,trade:f.trade,radius:f.radius,no_website:0}));return{token:'',list:j.results.map(r=>osmRow(f,r))}}
};
/* shared public servers: only for trying one search by hand, spaced out, never a silent backup */
const CRAFT={roofing:['roofer'],hvac:['hvac','heating_engineer'],plumbing:['plumber'],landscaping:['gardener','landscaper'],detailing:['car_detailing'],electrical:['electrician'],painting:['painter'],cleaning:['cleaning']};
const Public={last:0,seen:new Map(),
  async search(f){
    const key=[f.city.toLowerCase(),f.trade,f.radius].join('|');if(this.seen.has(key))return this.seen.get(key);
    const wait=Math.ceil((this.last+15000-Date.now())/1000);if(wait>0)throw new Error(`The public server is shared, so wait ${wait} more seconds.`);this.last=Date.now();
    const get=async(u,o)=>{let r;try{r=await fetch(u,{...o,credentials:'omit',signal:AbortSignal.timeout(40000)})}catch(e){throw new Error('The public map server did not answer. Try later, or use your local lookup.')}if(!r.ok)throw new Error(r.status===429||r.status===504?'The public map server is busy. Try later, or use your local lookup.':'The public map server returned error '+r.status);return r.json()};
    const g=(await get('https://nominatim.openstreetmap.org/search?'+new URLSearchParams({format:'jsonv2',limit:1,q:f.city})))[0];if(!g)throw new Error('Could not find that city.');
    const c={latitude:+g.lat,longitude:+g.lon},at=`(around:${Math.round(Math.min(f.radius,10)*1609)},${c.latitude},${c.longitude})`;
    const j=await get('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:`[out:json][timeout:25];(${CRAFT[f.trade].flatMap(t=>[`nwr["craft"="${t}"]["name"]${at};`,`nwr["shop"="${t}"]["name"]${at};`]).join('')});out tags center 100;`})});
    const list=j.elements.map(e=>{const t=e.tags,p=e.center||{lat:e.lat,lon:e.lon},w=t.website||t['contact:website']||'',fb=/facebook\.com|instagram\.com/i.test(w);return osmRow(f,{id:e.type[0]+e.id,name:t.name,phone:(t.phone||t['contact:phone']||'').split(';')[0],website:fb?'':w,social:fb?w:t['contact:facebook'],address:[[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' '),t['addr:city']].filter(Boolean).join(', '),distance:miles(c,{latitude:p.lat,longitude:p.lon})})});
    const out={token:'',list};this.seen.set(key,out);return out}
};
const sources=()=>[...(S.settings.osmUrl?[['local','My local lookup']]:[]),...(S.settings.googleKey?[['google','Google Maps']]:[]),['public','Public map (testing only)']];
const source=()=>{const s=sources();return s.some(x=>x[0]===find.src)?find.src:s[0][0]};
async function runFind(more){
  if(find.busy)return;if(!more){find.trade=$('#ft').value;find.city=$('#fc').value.trim();find.radius=+$('#fr').value;find.src=$('#fs')?.value||source();Object.assign(find,{res:null,token:'',center:null,used:source()})}
  if(!find.city)return toast('Type a city first.');
  find.busy=true;find.err='';render();
  try{const r=await{local:Local,google:Places,public:Public}[find.used].search(find,more?find.token:'');const seen=new Set((find.res||[]).map(x=>x.key));find.res=[...(find.res||[]),...r.list.filter(x=>!seen.has(x.key))];find.token=r.token}catch(e){find.err=e.message}
  find.busy=false;if(tab==='find')render()}
const inPipe=r=>S.leads.find(l=>r.placeId?l.placeId===r.placeId:r.osmId?l.osmId===r.osmId:false);
function addFound(r){let l=inPipe(r);if(!l){l=Object.assign(blankLead(),{name:r.name,trade:r.trade,city:r.city,address:r.address,phone:r.phone,placeId:r.placeId||'',osmId:r.osmId||'',source:r.placeId?'google':'osm'});if(r.website)Object.assign(l.research,{site:'has',siteUrl:r.website});S.leads.unshift(l)}l.skip=false;save();return l}
function finder(){
  const all=find.res||[],list=all.filter(r=>!find.none||!r.website).sort((a,b)=>(b.count||0)-(a.count||0)||a.dist-b.dist),src=sources(),osm=find.used!=='google';
  return`<div class="hd"><h1>Find leads</h1><button class="b" data-act="add">Add one by hand</button></div>
  <section class="panel" style="margin-top:0"><form id="ff" class="grid"><div class="f c3"><label for="ft">Trade</label><select id="ft">${Object.entries(TRADES).map(([k,t])=>`<option value="${k}" ${k===find.trade?'selected':''}>${t.label}</option>`).join('')}</select></div><div class="f c4"><label for="fc">City</label><input id="fc" value="${H(find.city)}" placeholder="Austin, TX"></div><div class="f c3"><label for="fr">Within</label><select id="fr">${[5,10,25,30].map(r=>`<option value="${r}" ${r===find.radius?'selected':''}>${r} miles</option>`).join('')}</select></div><div class="f c2" style="align-content:end"><button class="b go" ${find.busy?'disabled':''}>${find.busy?'Searching':'Search'}</button></div>
  <div class="c12 between" style="align-items:center"><div class="ck"><input type="checkbox" id="fn" ${find.none?'checked':''}><label for="fn">Hide businesses that list a website</label></div>${src.length>1?`<select id="fs" aria-label="Search with" style="width:auto">${src.map(([k,t])=>`<option value="${k}" ${k===source()?'selected':''}>${t}</option>`).join('')}</select>`:''}</div></form>
  ${src[0][0]==='public'?'<p class="note" style="margin-top:16px">This uses a shared public map, so it is for a quick try only. Add a Google key or your local lookup in Settings.</p>':''}
  ${find.err?`<p class="note" role="alert" style="margin-top:16px">${H(find.err)}</p>`:''}
  ${find.res?(list.length?`<div class="tw"><table class="cards"><thead><tr><th>Business</th><th>Phone</th><th>Website</th><th>Distance</th><th>Do next</th></tr></thead><tbody>${list.map(r=>{const l=inPipe(r);return`<tr><td>${r.maps?`<a href="${H(link(r.maps))}" target="_blank" rel="noopener"><b>${H(r.name)}</b></a>`:`<b>${H(r.name)}</b>`}<small>${r.rating?`${r.rating} stars, ${r.count} reviews`:H(r.address)}</small></td><td>${H(r.phone)||'Not listed'}</td><td>${r.website?`<a href="${H(link(r.website))}" target="_blank" rel="noopener">Has a site</a>`:r.social?'Social page only':'None listed'}</td><td>${r.dist.toFixed(1)} mi</td><td><button class="b sm go" data-act="pick" data-key="${H(r.key)}">${l&&l.stage>0?'Open site':r.website?'Check it':'Research'}</button></td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty">${all.length?'Every business here lists a website.':'Nothing found. Try a bigger area.'}</div>`)+(find.token?`<button class="b" style="margin-top:16px" data-act="more" ${find.busy?'disabled':''}>Load 20 more</button>`:''):''}
  ${find.res&&osm?'<p class="sub" style="margin-top:14px">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. It misses many businesses and websites, so check each one.</p>':''}</section>`}

/* ---------- research ---------- */
const gDet={}, dom={};
function gate(l){const c=checks(l),left=c.filter(x=>!x[1]).length;return`<h2>${left?`${left} left`:'Ready to build'}</h2><ul>${c.map(([t,ok])=>`<li class="${ok?'ok':''}">${H(t)}</li>`).join('')}</ul><button class="b go" data-act="next" data-id="${l.id}" ${left?'disabled':''}>Build site</button><button class="txt" data-act="skip" data-id="${l.id}">Skip this business</button>`}
const guesses=l=>{const n=slug(l.name).replace(/-/g,''),c=slug(town(l)).replace(/-/g,'');return[...new Set([n+'.com',n+c+'.com',slug(l.name)+'.com'])].filter(x=>x.length>6&&x.length<68)};
async function checkDomains(l){dom[l.id]='busy';render();
  dom[l.id]=await Promise.all(guesses(l).map(async d=>{try{const j=await(await fetch('https://dns.google/resolve?type=A&name='+d,{credentials:'omit'})).json();return[d,j.Status===3?'Nothing there':j.Answer?.length?'live':'Could not tell']}catch(e){return[d,'Could not tell']}}));if(tab==='research')render()}
async function loadDetails(l){try{const g=await Places.details(l.placeId),r=l.research;gDet[l.id]=g;if(!l.phone&&g.nationalPhoneNumber)l.phone=g.nationalPhoneNumber;if(!r.hours&&g.regularOpeningHours)r.hours=g.regularOpeningHours.weekdayDescriptions.join('\n');if(!r.rating&&g.rating)r.rating=String(g.rating);if(!r.count&&g.userRatingCount)r.count=String(g.userRatingCount);if(!r.site&&g.websiteUri){r.site='has';r.siteUrl=g.websiteUri}save();if(tab==='research')render()}catch(e){toast(e.message)}}
function research(){
  const list=S.leads.filter(l=>l.stage===0&&!l.skip&&!l.dnc);
  if(!list.length)return`<div class="hd"><h1>Research</h1></div><section class="panel" style="margin-top:0"><div class="empty">Nothing to research.<br><button class="b go" data-act="tab" data-v="find">Find leads</button></div></section>`;
  if(!list.some(l=>l.id===resId))resId=list[0].id;const l=L(resId),r=l.research,g=gDet[l.id],D=dom[l.id];
  const f=(k,lab,o={})=>`<div class="f ${o.c||'c12'}"><label for="r-${k}">${lab}</label>${o.area?`<textarea id="r-${k}" data-res="${k}" placeholder="${H(o.ph||'')}">${H(r[k])}</textarea>`:`<input id="r-${k}" type="${o.t||'text'}" data-res="${k}" value="${H(o.v??r[k])}" placeholder="${H(o.ph||'')}">`}${o.h?`<small>${o.h}</small>`:''}</div>`;
  const ck=(k,t)=>`<div class="ck c12"><input type="checkbox" id="r-${k}" data-res="${k}" ${r[k]?'checked':''}><label for="r-${k}">${t}</label></div>`;
  const ld=(k,lab,h)=>`<div class="f c6"><label for="l-${k}">${lab}</label><input id="l-${k}" data-lead="${k}" value="${H(l[k])}">${h?`<small>${h}</small>`:''}</div>`;
  const facts=['rating','count','years','cred','warranty','hours'].some(k=>r[k]);
  return`<div class="hd"><h1>${H(l.name)}</h1>${list.length>1?`<select id="rl" aria-label="Business" style="width:auto;max-width:100%">${list.map(x=>`<option value="${x.id}" ${x.id===l.id?'selected':''}>${H(x.name)}</option>`).join('')}</select>`:''}</div>
  <div class="rsch"><div>
  <section class="panel"><h2>Do they have a website?</h2><p class="sub">Open both links, then pick what you found.</p>
  <div class="row" style="margin-top:16px"><a class="b" data-seen="google" href="https://www.google.com/search?q=${encodeURIComponent(`"${l.name}" ${l.city}`)}" target="_blank" rel="noopener">Search Google</a><a class="b" data-seen="listing" href="${H('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l.name+' '+l.city)+(l.placeId?'&query_place_id='+encodeURIComponent(l.placeId):''))}" target="_blank" rel="noopener">Open Google listing</a><button class="txt" data-act="domains" data-id="${l.id}" ${D==='busy'?'disabled':''}>${D==='busy'?'Checking':'Guess their .com'}</button></div>
  ${Array.isArray(D)?`<div style="margin-top:14px">${D.map(([d,st])=>`<div class="dl">${st==='live'?`<a href="https://${H(d)}" target="_blank" rel="noopener">${H(d)}</a><span>Something is there, open it</span>`:`<span>${H(d)}</span><span>${st}</span>`}</div>`).join('')}</div>`:''}
  <div class="seg" role="group" aria-label="What you found" style="margin-top:16px">${[['none','No website'],['social','Only a social page'],['has','Has a website']].map(([k,t])=>`<button data-act="siteis" data-id="${l.id}" data-v="${k}" aria-pressed="${r.site===k}">${t}</button>`).join('')}</div>
  ${r.site==='has'?`<div class="grid" style="margin-top:16px"><p class="note c12">Best to skip this one. Only go on if their site is clearly broken or hard to use.</p>${f('siteUrl','Their website',{t:'url',ph:'https://'})}${ck('override','Pitch them a redesign anyway')}${f('overrideNote','What is wrong with it',{area:1,ph:'Text runs off the screen on phones',h:'At least 15 characters.'})}</div>`:''}</section>
  <section class="panel"><div class="between"><h2>What do they do?</h2>${l.placeId&&S.settings.googleKey?`<button class="b sm" data-act="details" data-id="${l.id}">Fill from Google</button>`:''}</div>
  <div class="grid" style="margin-top:16px">${f('services','Services',{area:1,ph:'Roof repair\nGutter cleaning | One story homes',h:'One per line. Add detail after a | if you have it.'})}${ld('phone','Phone')}${ld('hoods','Areas they cover','Separate with commas.')}
  ${g?.reviews?.length?`<div class="c12"><span class="mono">Reviews from Google</span><p class="sub">Read these, then write the themes yourself. They are not saved.</p>${g.reviews.map(x=>`<div class="quote"><b>${H(x.authorAttribution?.displayName||'Google user')}</b>, ${H(x.rating)} stars<br>${H(x.text?.text||'')}</div>`).join('')}</div>`:''}
  ${f('themes','What reviews keep saying',{area:1,ph:'Shows up on time\nExplains the price first',h:'One per line, in your own words.'})}${ck('noReviews','They have no reviews')}</div>
  <details class="more" ${facts?'open':''}><summary>Hours, rating and proven facts (optional)</summary><div class="grid">${f('hours','Hours',{area:1,ph:'Mon to Fri, 8 AM to 5 PM'})}${f('rating','Google rating',{c:'c4',ph:'4.8'})}${f('count','Google reviews',{c:'c4',ph:'64'})}${f('accent','Site color',{t:'color',c:'c4',v:/^#[0-9a-f]{6}$/i.test(r.accent)?r.accent:TRADES[l.trade].accent})}${[['years','Years in business','12'],['cred','License or insurance','License #12345'],['warranty','Warranty','5y']].map(([k,t,ph])=>f(k,t,{c:'c4',ph})+f(k+'Src','Where you found it',{c:'c8'})).join('')}</div></details>
  <div class="grid" style="margin-top:20px">${ck('honest','I checked all of this myself and made nothing up')}</div></section>
  </div><aside class="gate" id="gate" aria-label="What is left">${gate(l)}</aside></div>`}

/* ---------- site ---------- */
function liveBlock(l){if(!initial(l))return'Unlocks after they pay.';if(!siteFor(l).verified)return'The owner has to approve the facts and wording first.';return''}
function site(){
  const list=S.leads.filter(l=>l.stage>0);if(!list.length)return`<div class="hd"><h1>Sites</h1></div><section class="panel" style="margin-top:0"><div class="empty">No sites yet. Finish researching a business to build its site.</div></section>`;
  if(!list.some(l=>l.id===genId))genId=(list.find(l=>l.stage===1)||list[0]).id;const l=L(genId),s=siteFor(l);
  const fi=(k,lab,t,h)=>`<div class="f"><label for="g-${k}">${lab}</label>${t==='area'?`<textarea id="g-${k}" data-site="${k}">${H(s[k])}</textarea>`:`<input id="g-${k}" type="${t||'text'}" data-site="${k}" value="${H(s[k])}">`}${h?`<small>${h}</small>`:''}</div>`;
  const lf=(k,lab,h,t)=>`<div class="f"><label for="l-${k}">${lab}</label><input id="l-${k}" type="${t||'text'}" data-lead="${k}" value="${H(l[k])}">${h?`<small>${h}</small>`:''}</div>`;
  return`<div class="hd"><h1>Sites</h1>${list.length>1?`<select id="gl" aria-label="Business" style="width:auto;max-width:100%">${list.map(x=>`<option value="${x.id}" ${x.id===l.id?'selected':''}>${H(x.name)}</option>`).join('')}</select>`:''}</div><div class="gen"><section class="panel"><h2>Put up a free preview</h2><p class="sub">Download the site, put it in a folder, and drop the folder on Netlify. No .com until they pay.</p>
  <div class="row" style="margin-top:16px"><button class="b go" data-act="dlsite">Download site</button><a class="b" href="https://app.netlify.com/drop" target="_blank" rel="noopener">Open Netlify</a></div>${lf('previewUrl','Paste the free link here','','url')}
  ${l.stage===1?'<div class="row" style="margin-top:14px"><button class="b go" data-act="tab" data-v="contact">Next: contact them</button></div>':''}
  <details class="more"><summary>Change the words</summary>${lf('name','Name')}${lf('phone','Phone')}${lf('hoods','Areas','Separate with commas.')}${fi('accent','Color','color')}${fi('services','Services','area','One per line. Detail and price are optional: name | detail | price')}${fi('head','Headline','','Blank uses their name, trade and services.')}${fi('sub','Intro','area','Blank leaves it off.')}<div class="row"><button class="txt" data-act="resetsite">Reset the words</button></div></details>
  <details class="more"><summary>Facts from the owner</summary><p class="sub">Blank ones stay off the site.</p>${fi('hours','Hours','area')}${fi('years','Years working')}${fi('warranty','Warranty')}${fi('cred','License or insurance')}${fi('reviews','Reviews','area','Real 5-star reviews they said you can use. One per line: name | area | quote')}${fi('instagram','Instagram link')}${fi('facebook','Facebook link')}</details>
  <details class="more" ${initial(l)?'open':''}><summary>Launch version</summary><div class="ck" style="margin:8px 0 14px"><input type="checkbox" id="g-verified" data-site="verified" ${s.verified?'checked':''}><label for="g-verified">The owner approved every fact and promise on this page</label></div><button class="b go" data-act="dllive" id="lbtn" ${liveBlock(l)?'disabled':''}>Download launch site</button><p class="sub" id="lb">${H(liveBlock(l))}</p></details></section>
  <section class="stage" aria-label="Preview"><div class="bar"><div class="row"><div class="seg"><button data-act="dev" data-v="desktop" aria-pressed="${dev==='desktop'}">Desktop</button><button data-act="dev" data-v="mobile" aria-pressed="${dev==='mobile'}">Phone</button></div><select id="lay" aria-label="Layout" style="width:auto"><option value="">Auto${l.pick?'':': '+LAYOUTS[layoutOf(l)]}</option>${Object.entries(LAYOUTS).map(([k,t])=>`<option value="${k}" ${l.pick===k?'selected':''}>${t}</option>`).join('')}</select><button class="b sm go" data-act="shuffle">Shuffle Layout</button></div><button class="txt" data-act="full">Open full size</button></div>${(x=>x?`<p class="clash">Same layout as ${H(x.name)}, the preview next to it. Shuffle to change it.</p>`:'')(layoutClash(l,S.leads))}<div class="view"><iframe title="Preview of ${H(l.name)}" sandbox="allow-scripts allow-forms"></iframe></div></section></div>`}
function fit(){const v=$('.view');if(!v)return;const f=$('iframe',v),w=dev==='mobile'?390:1280,k=Math.min(1,v.clientWidth/w);f.style.width=w+'px';f.style.height=v.clientHeight/k+'px';f.style.transform=`scale(${k})`;f.style.left=Math.max(0,(v.clientWidth-w*k)/2)+'px'}
let pt;const preview=now=>{clearTimeout(pt);pt=setTimeout(()=>{const f=$('.view iframe'),l=L(genId);if(f&&l){f.srcdoc=generateSite(l);fit()}},now?0:500)};
addEventListener('resize',fit);

/* ---------- contact ---------- */
const me=()=>S.settings.me||'[your name]', has=l=>l.research.site==='has';
const opener=l=>`Hey, is this the owner? My name's ${me()}, I make websites for local businesses around ${town(l)}. ${has(l)?'I had a look at your site and made you a free sample of a new one.':"I couldn't find a website for you, so I made you a free sample."} Can I text you the link?`;
function draft(l){const u=l.previewUrl||'[preview link]';
  if(l.stage===2&&l.kind==='pay')return`Glad you like it! It's ${flat(l.fee)} to launch on your own .com, then ${flat(l.retainer)}/mo starting next month for hosting, the domain and small edits. You can pay here: ${S.settings.paypal||'[PayPal link]'} and I'll get it live.`;
  if(l.stage===2)return`Hey, it's ${me()}. Did you get a chance to look at the sample site for ${l.name}? ${u}\n\nHappy to change anything. If it's not for you, just say so and I'll leave you alone.`;
  return`Hey, it's ${me()} from the call. Here's the free sample site for ${l.name}: ${u}\n\nThe wording is a draft, so tell me what you'd change. If it's not for you, just say so and I won't text again.`}
const msgOf=l=>l.msg||draft(l);
function block(l,m=msgOf(l)){const x=/\[(your name|preview link|PayPal link)\]/.exec(m);return x?({'preview link':'Add the free preview link first.','your name':'Add your name in Settings first.','PayPal link':'Add your PayPal link in Settings first.'})[x[1]]:e164(l.phone).length<11?'This business needs a full phone number.':''}
function contact(){
  const list=S.leads.filter(l=>(l.stage===1||l.stage===2)&&!l.dnc).sort((a,b)=>a.stage-b.stage);
  return`<div class="hd"><div><h1>Contact</h1><p>Call first. Send the link only after they say yes to it.</p></div></div>
  ${list.length?`<div class="outs">${list.map(l=>{const m=msgOf(l),b=block(l,m);return`<article class="panel" data-card="${l.id}"><div class="between"><div><h2>${H(l.name)}</h2><p class="sub">${H(l.phone)||'No phone yet'}${l.sentAt?`, contacted ${nice(l.sentAt)}`:''}</p></div><button class="b go" data-act="call" data-id="${l.id}">Call</button></div>
  ${l.stage===1?`<div class="say"><span class="mono">Say this</span>${H(opener(l))}</div>`:`<div class="seg" role="group" aria-label="Message"><button data-act="kind" data-id="${l.id}" data-v="follow" aria-pressed="${l.kind!=='pay'}">Follow up</button><button data-act="kind" data-id="${l.id}" data-v="pay" aria-pressed="${l.kind==='pay'}">They said yes</button></div>`}
  ${l.previewUrl?'':`<div class="f"><label for="u-${l.id}">Free preview link</label><input id="u-${l.id}" type="url" data-url="${l.id}" placeholder="https://name.netlify.app"></div>`}
  <div class="f"><label for="m-${l.id}">Then send this</label><textarea id="m-${l.id}" data-msg="${l.id}">${H(m)}</textarea></div><p class="note" data-block ${b?'':'hidden'}>${H(b)}</p>
  <div class="row"><button class="b" data-act="wa" data-id="${l.id}">WhatsApp</button><button class="b" data-act="text" data-id="${l.id}">Text</button><button class="b" data-act="copy" data-id="${l.id}">Copy</button></div>
  <div class="row" style="justify-content:space-between"><button class="txt" data-act="dnc" data-id="${l.id}">They said no</button>${l.stage===1?`<button class="txt" data-act="sent" data-id="${l.id}">Mark contacted</button>`:`<button class="b go" data-act="next" data-id="${l.id}">They paid</button>`}</div></article>`}).join('')}</div>`:'<section class="panel" style="margin-top:0"><div class="empty">Nobody to contact yet. Build a site first.</div></section>'}`}
function sent(l){if(l.stage===1)commit(`${l.name} moved to Contacted`,()=>{l.stage=2;l.sentAt=isoDay();l.follow=isoDay(3);l.msg='';l.kind='follow'})}
async function copy(t,ok){try{await navigator.clipboard.writeText(t)}catch(e){const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();const done=document.execCommand('copy');a.remove();if(!done)return toast('Could not copy. Select the text and copy it yourself.')}toast(ok)}

/* ---------- settings + backup ---------- */
function settings(){const s=S.settings,f=(k,l,t,h,c='c6')=>`<div class="f ${c}"><label for="s-${k}">${l}</label><input id="s-${k}" name="${k}" type="${t}" value="${H(s[k])}" autocomplete="off" ${t==='number'?'step="0.01" min="0"':''} ${k==='osmUrl'?'placeholder="http://127.0.0.1:8787"':''}>${h?`<small>${h}</small>`:''}</div>`;
  return`<div class="hd"><h1>Settings</h1></div><section class="panel" style="margin-top:0"><form id="sf" class="grid">${f('me','Your first name','text')}${f('paypal','PayPal link','url')}
  ${f('googleKey','Google Places API key','password','Limit this key in Google Cloud to Places API (New) and '+H(location.origin)+'/*')}${f('osmUrl','Local Endpoint URL','url','Your own map lookup on this computer. Leave blank if you do not run it.')}
  ${f('feePct','PayPal fee %','number')}${f('feeFixed','PayPal fixed fee ($)','number')}<div class="c12"><button class="b go">Save</button></div></form></section>
  <section class="panel"><h2>Backup</h2><p class="sub">Everything is saved only in this browser. A backup has all your clients and a spreadsheet copy, without your keys.</p><div class="row" style="margin-top:16px"><button class="b go" data-act="backup">Download backup</button><button class="txt" data-act="restore">Restore a backup</button></div><input type="file" id="rf" accept=".json,application/json" hidden></section>`}
function csv(){
  const c=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const head=['Business','Trade','City','Phone','Email','Step','Setup Price','Monthly Price','Date Paid','Date In Bank','Total Paid','PayPal Fees','Moved to Robinhood','Next Bill','Preview Link','Custom Domain','Registrar','Domain Cost','Renewal','Follow Up','Website Check','Redesign Reason','Notes'];
  const rows=S.leads.map(l=>{const p=initial(l),B=bought(l),sum=f=>round2(l.payments.reduce((a,x)=>a+f(x),0));return[l.name,TRADES[l.trade].label,l.city,l.phone,l.email,l.skip?'Skipped':l.canceled?'Canceled':STEPS[l.stage],l.fee,l.retainer,p?.paid,p?.settled,sum(x=>x.amount),sum(x=>x.fee),sum(x=>x.moved),l.nextBill,l.previewUrl,l.domain,B?l.registrar:'',B?l.domainCost:'',l.renewal,l.follow,({none:'No website',social:'Social page only',has:'Has a website'})[l.research.site]||'Not checked',l.research.override?l.research.overrideNote:'',l.notes]});
  dl('agency-clients-'+isoDay()+'.csv','\ufeff'+[head,...rows].map(r=>r.map(c).join(',')).join('\r\n'),'text/csv')}
function dl(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
function tidy(n,add){const safe=x=>/^[a-z0-9]+$/i.test(x)?x:uid(),R=blankResearch();n.id=safe(n.id);for(const k in R)if(typeof n.research[k]!==typeof R[k])n.research[k]=R[k];for(const k of['fee','retainer','domainCost','domainYears'])n[k]=+n[k]||0;for(const k of['phone','city','hoods','follow','nextBill','notes','previewUrl','domain','renewal','email','address','msg'])n[k]=String(n[k]??'');if(!REG[n.registrar])n.registrar='Cloudflare';n.pick=LAYOUTS[n.pick]?n.pick:'';n.layout=LAYOUTS[n.layout]?n.layout:'';n.built=add?0:+n.built||0;
    n.payments=n.payments.map(p=>({id:safe(p.id),type:p.type==='monthly'?'monthly':'initial',amount:+p.amount||0,fee:+p.fee||0,moved:+p.moved||0,paid:String(p.paid||isoDay()),settled:String(p.settled||''),movedOn:String(p.movedOn||'')}));return n}
/* businesses found by the automatic runs: public facts only, added once, never replacing what is here */
const FEED='https://commandcenter12.github.io/site-previews/leads.json';let fedAt=0,noLook=[];
const okLead=l=>l&&typeof l.name==='string'&&TRADES[l.trade]&&Number.isInteger(l.stage)&&l.stage>=0&&l.stage<(l.v===2?5:10)&&Array.isArray(l.payments||[]);
async function loadFeed(){
  if(Date.now()-fedAt<3e5)return;fedAt=Date.now();let j;
  try{const r=await fetch(FEED,{cache:'no-store'});if(!r.ok)return;j=await r.json()}catch(e){return}
  if(!Array.isArray(j.leads))return;sync();
  const a=document.activeElement;if($('#dlg').open||(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))){fedAt=0;return}
  const num=l=>e164(l.phone),list=j.leads.filter(l=>okLead(l)&&l.stage===1&&/^[a-z0-9]+$/.test(l.id)&&!S.settings.fed.includes(l.id));if(!list.length)return;
  const fresh=[];
  for(const f of list){const n=tidy(real([f])[0],true),old=L(n.id);n.payments=[];S.settings.fed.push(n.id);
    if(old){if(noLook.includes(n.id)&&old.stage===1&&!old.pick){old.layout=n.layout;old.site=n.site;old.research.services=n.research.services;old.research.hours=n.research.hours}}
    else if(!S.leads.some(x=>num(x)&&num(x)===num(n)))fresh.push(n)}
  S.leads=[...S.leads,...fresh];fresh.forEach(giveLayout);undo=null;save();render();if(fresh.length)toast(`${fresh.length} new ${fresh.length===1?'business':'businesses'} ready to call`)
}
function restore(file){file.text().then(t=>{const j=JSON.parse(t);if(!Array.isArray(j.leads)||!j.leads.every(l=>l&&typeof l.name==='string'&&TRADES[l.trade]&&Number.isInteger(l.stage)&&l.stage>=0&&l.stage<(l.v===2?5:10)&&Array.isArray(l.payments||[])))throw 0;const add=j.add===true,list=real(j.leads).filter(l=>!add||!S.leads.some(x=>x.id===l.id));if(add&&!list.length)return toast('You already have all of these.');
  ask({title:add?`Add ${list.length} businesses?`:'Restore this backup?',text:add?'The ones you already have stay as they are.':`Its ${list.length} businesses will replace the ${S.leads.length} here.`,ok:add?'Add':'Replace',onOk:()=>{commit(add?'Businesses added':'Backup restored',()=>{if(!add){S.settings.backedUp=true;S.settings.fed=list.map(n=>n.id);fedAt=0}S.leads=[...(add?S.leads:[]),...list.map(n=>tidy(n,add))];ensureLayouts()})}})}).catch(()=>toast('That file is not a backup from this app.'))}

/* ---------- render + events ---------- */
const TABS=[['board','Board'],['find','Find'],['research','Research'],['site','Sites'],['contact','Contact'],['settings','Settings']], VIEW={board,find:finder,research,site,contact,settings};
function render(){
  const was=$('main').dataset.tab,n={research:S.leads.filter(l=>l.stage===0&&!l.skip&&!l.dnc).length,contact:S.leads.filter(l=>l.stage===1&&!l.dnc).length};
  $('.tabs').innerHTML=TABS.map(([k,t])=>`<button role="tab" data-act="tab" data-v="${k}" aria-selected="${tab===k}">${t}${n[k]?`<span class="n">${n[k]}</span>`:''}</button>`).join('');
  $('main').innerHTML=(tab==='board'&&S.leads.length&&!S.settings.backedUp?'<div class="bar1" role="status"><span>Your clients are saved only in this browser. Keep a copy.</span><button class="b sm" data-act="backup">Download backup</button></div>':'')+VIEW[tab]();
  $('main').dataset.tab=tab;if(was!==tab)scrollTo(0,0);if(tab==='site')preview(1)}
const pay=(b,l)=>l.payments.find(p=>p.id===b.dataset.p);
const ACT={
  tab:b=>{tab=b.dataset.v;render()},undo:()=>{if(undo){S.leads=JSON.parse(undo);undo=null;save();render();toast('Undone')}},
  add:()=>edit(),edit:(b,l)=>edit(l),next:(b,l)=>advance(l),step:b=>{stepF=stepF===+b.dataset.i?null:+b.dataset.i;render()},settle:(b,l)=>settle(l,pay(b,l)),move:(b,l)=>move(l,pay(b,l)),
  remind:(b,l)=>S.settings.paypal?copy(`Hey, ${S.settings.me||"it's your web person"} here. The ${flat(l.retainer)} for ${l.name}'s site is due ${nice(l.nextBill)}. You can pay here: ${S.settings.paypal}. Need anything changed on the site? Let me know.`,'Reminder copied'):toast('Add your PayPal link in Settings first.'),
  more:()=>runFind(true),pick:b=>{const l=addFound(find.res.find(r=>r.key===b.dataset.key));l.stage>0?build(l):openResearch(l)},
  siteis:(b,l)=>{l.research.site=b.dataset.v;save();render()},domains:(b,l)=>checkDomains(l),details:(b,l)=>{b.disabled=true;b.textContent='Loading';loadDetails(l).finally(()=>{if(b.isConnected){b.disabled=false;b.textContent='Fill from Google'}})},
  skip:(b,l)=>commit(`${l.name} skipped`,()=>l.skip=true),unskip:(b,l)=>commit(`${l.name} reopened`,()=>l.skip=false),
  dlsite:()=>dl('index.html',generateSite(L(genId)),'text/html'),dllive:()=>{const l=L(genId);if(!liveBlock(l))dl('index.html',generateSite(l,{live:true}),'text/html')},resetsite:()=>commit('Words reset',()=>{L(genId).site={}}),
  shuffle:()=>{const l=L(genId);l.pick=nextLayout(l,S.leads);save();render();toast(`Now showing ${LAYOUTS[l.pick]}`)},
  full:()=>{const w=URL.createObjectURL(new Blob([`<!DOCTYPE html><title>Preview</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%;display:block}</style><iframe sandbox="allow-scripts allow-forms" srcdoc="${H(generateSite(L(genId)))}"></iframe>`],{type:'text/html;charset=utf-8'}));open(w,'_blank');setTimeout(()=>URL.revokeObjectURL(w),60000)},
  dev:b=>{dev=b.dataset.v;$$('.bar .seg button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===dev));fit()},
  kind:(b,l)=>{l.kind=b.dataset.v;l.msg='';save();render()},call:(b,l)=>{if(e164(l.phone).length<11)return toast('This business needs a full phone number.');location.href='tel:+'+e164(l.phone)},
  copy:(b,l)=>{const x=block(l);if(x&&!/phone/.test(x))return toast(x);copy(msgOf(l),'Message copied')},
  wa:(b,l)=>{const x=block(l);if(x)return toast(x);open(`https://wa.me/${e164(l.phone)}?text=${encodeURIComponent(msgOf(l))}`,'_blank','noopener');sent(l)},
  text:(b,l)=>{const x=block(l);if(x)return toast(x);location.href=`sms:+${e164(l.phone)}?&body=${encodeURIComponent(msgOf(l))}`;sent(l)},
  sent:(b,l)=>sent(l),dnc:(b,l)=>commit(`${l.name} will not be contacted again`,()=>{l.dnc=true;l.follow=''}),
  backup:()=>{csv();dl('agency-backup-'+isoDay()+'.json',JSON.stringify({leads:S.leads},null,1),'application/json');S.settings.backedUp=true;save();render();toast('Backup downloaded')},restore:()=>$('#rf').click()
};
document.addEventListener('click',e=>{const a=e.target.closest('[data-seen]');if(a){const l=L(resId);l.research[a.dataset.seen]=true;save();$('#gate').innerHTML=gate(l)}const b=e.target.closest('[data-act]');if(b&&!b.disabled)ACT[b.dataset.act](b,b.dataset.id&&L(b.dataset.id))});
document.addEventListener('submit',e=>{if(e.target.id==='ff'){e.preventDefault();runFind()}if(e.target.id==='sf'){e.preventDefault();const v=Object.fromEntries(new FormData(e.target)),old=S.settings.osmUrl;v.osmUrl=v.osmUrl.trim().replace(/\/+$/,'');
  if(v.paypal&&!link(v.paypal))return toast('The PayPal link must start with https://');if(v.osmUrl&&!/^(https:\/\/[^/]+|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/i.test(v.osmUrl))return toast('The local endpoint looks like http://127.0.0.1:8787');
  for(const k in v)S.settings[k]=k.startsWith('fee')?Math.max(0,+v[k]||0):v[k].trim();Object.assign(find,{res:null,token:'',err:''});save();toast('Saved');
  if(v.osmUrl&&v.osmUrl!==old)Local.get('/health').then(h=>toast(`Local lookup works: ${(+h.businesses).toLocaleString()} businesses, ${h.region}`)).catch(x=>toast('Saved, but: '+x.message))}});
document.addEventListener('input',e=>{const t=e.target,d=t.dataset,val=t.type==='checkbox'?t.checked:t.value;
  if(t.id==='q'){q=t.value;const p=t.selectionStart;render();const n=$('#q');if(n){n.focus();n.setSelectionRange(p,p)}}
  if(tab==='research'&&(d.res||d.lead)){const l=L(resId);if(d.res)l.research[d.res]=val;else l[d.lead]=val;l.msg='';save();$('#gate').innerHTML=gate(l)}
  if(tab==='site'&&(d.site||d.lead)){const l=L(genId);if(d.site)l.site={...l.site,[d.site]:val};else{l[d.lead]=val.trim();l.msg=''}save();preview();const x=liveBlock(l);$('#lb').textContent=x;$('#lbtn').disabled=!!x}
  if(d.msg){const l=L(d.msg),c=t.closest('[data-card]');l.msg=t.value;save();const b=block(l,t.value),n=$('[data-block]',c);n.textContent=b;n.hidden=!b}});
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;
  if(t.id==='fn'){find.none=t.checked;render()}if(t.id==='fs'){find.src=t.value}if(t.id==='gl'){genId=t.value;render()}if(t.id==='rl'){resId=t.value;render()}if(t.id==='lay'){const l=L(genId);l.pick=t.value;if(!t.value)l.layout=autoLayout(l,S.leads);save();render()}
  if(d.lead==='previewUrl'&&t.value&&!link(t.value))toast('The link must start with https://');
  if(d.url){const u=t.value.trim();if(u&&!link(u))return toast('The link must start with https://');const l=L(d.url);l.previewUrl=u;l.msg='';save();render()}
  if(t.id==='rf'&&t.files[0]){restore(t.files[0]);t.value=''}});
pull();noLook=S.leads.filter(l=>!LAYOUTS[l.layout]).map(l=>l.id);ensureLayouts();save();render();loadFeed();
