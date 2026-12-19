/* Turns one lead into one self-contained website. Four separate layouts; every line of text comes from the research or the owner. */
(function(){
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,t)=>'#'+rgb(a).map((v,i)=>Math.round(v+(rgb(b)[i]-v)*t).toString(16).padStart(2,'0')).join('');
const lum=h=>{const[r,g,b]=rgb(h).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
const contrast=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return(x+.05)/(y+.05)};
const dark=(c,bg)=>{for(let i=0;i<14&&contrast(c,bg)<4.6;i++)c=mix(c,'#000000',.12);return c};
const http=u=>/^https?:\/\//i.test(u||'')?u:'';
const hash=s=>[...String(s)].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);

window.escHtml=esc;
window.lines=t=>String(t||'').split('\n').map(x=>x.trim()).filter(Boolean);
window.parseReviews=t=>String(t||'').split('\n').map(l=>l.split('|').map(s=>s.trim())).filter(a=>a.length>=3&&a[2]).map(a=>({name:a[0],loc:a[1],text:a.slice(2).join('|')}));

/* ---------- which layout ---------- */
window.LAYOUTS={A:'Broadsheet',B:'Photo split',C:'Index table',D:'Trade sheet'};
const KEYS='ABCD';
window.layoutOf=l=>LAYOUTS[l.pick]?l.pick:LAYOUTS[l.layout]?l.layout:KEYS[(Object.keys(TRADES).indexOf(l.trade)+hash(l.id))%4];
const near=(l,all)=>{const o=all.filter(x=>x.built&&x!==l).sort((a,b)=>a.built-b.built);return{before:o.filter(x=>x.built<l.built).reverse(),after:o.find(x=>x.built>l.built)}};
/* starts from trade + business ID, never matches the preview before or after it, and avoids the last three when it can */
window.autoLayout=(l,all)=>{
  const{before,after}=near(l,all),start=KEYS.indexOf(layoutOf({trade:l.trade,id:l.id})),turn=[0,1,2,3].map(i=>KEYS[(start+i)%4]);
  const no=[before[0],after].filter(Boolean).map(layoutOf),soft=before.slice(0,3).map(layoutOf);
  return turn.find(k=>!no.includes(k)&&!soft.includes(k))||turn.find(k=>!no.includes(k));
};
window.layoutClash=(l,all)=>{const{before,after}=near(l,all);return[before[0],after].find(x=>x&&layoutOf(x)===layoutOf(l))};
window.nextLayout=(l,all)=>{const{before,after}=near(l,all),no=[before[0],after].filter(Boolean).map(layoutOf),i=KEYS.indexOf(layoutOf(l)),t=[1,2,3].map(n=>KEYS[(i+n)%4]);return t.find(k=>!no.includes(k))||t[0]};

/* ---------- content: blank means it is left off the page ---------- */
window.siteDefaults=function(lead){
  const t=TRADES[lead.trade]||TRADES.roofing,r=lead.research||{};
  return{accent:/^#[0-9a-f]{6}$/i.test(r.accent)?r.accent:t.accent,head:'',sub:'',services:r.services||'',hours:r.hours||'',years:r.years||'',warranty:r.warranty||'',cred:r.cred||'',reviews:'',instagram:'',facebook:'',photos:'',verified:false};
};
window.siteFor=lead=>Object.assign(siteDefaults(lead),lead.site||{});
const low=s=>/^[A-Z][a-z]/.test(s)?s[0].toLowerCase()+s.slice(1):s;
const listing=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];

function facts(lead,live){
  const t=TRADES[lead.trade]||TRADES.roofing,s=siteFor(lead),r=lead.research||{},city=(lead.city||'').split(',')[0].trim(),name=lead.name||'Your Business';
  const services=lines(s.services).slice(0,12).map(l=>{const[n,d='',p='']=l.split('|').map(x=>x.trim());return{n,d,p:/[$\d]/.test(p)?p:''}}).filter(x=>x.n);
  const order=String(s.photos||'').split(',').map(x=>parseInt(x,10)).filter(i=>t.photos[i]),turn=hash(lead.id||name)%3;
  const idx=order.length?order:[turn,...t.photos.keys()].filter((x,i,a)=>a.indexOf(x)===i);
  const pic=(i,w,h)=>{const p=t.photos[idx[i%idx.length]];return`<img src="https://images.unsplash.com/photo-${p[0]}?auto=format&amp;fit=crop&amp;q=75&amp;w=${w}&amp;h=${h}" width="${w}" height="${h}" alt="${esc(p[1].replace(/^./,c=>c.toUpperCase()))}"${i?' loading="lazy"':''}>`};
  const q=encodeURIComponent(lead.address||[name,lead.city].filter(Boolean).join(' ')),area=String(lead.hoods||'').split(',').map(x=>x.trim()).filter(Boolean);
  const rating=r.rating?`${r.rating} stars on Google${r.count?` from ${r.count} reviews`:''}`:'';
  const F={name,label:t.label,city,area:listing(area.length?area:[city].filter(Boolean)),phone:lead.phone||'',tel:'tel:'+String(lead.phone||'').replace(/[^\d+]/g,''),email:lead.email||'',address:lead.address||'',
    maps:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([name,lead.address||lead.city].filter(Boolean).join(' ')),embed:`https://www.google.com/maps?q=${q}&output=embed`,
    services,hours:lines(s.hours),rating,themes:lines(r.themes),reviews:parseReviews(s.reviews),years:s.years?(/^\d+$/.test(s.years)?s.years+' years':s.years):'',cred:s.cred,warranty:s.warranty,head:lines(s.head).join(' '),sub:s.sub,pic,
    social:live?[['Instagram',s.instagram],['Facebook',s.facebook]].filter(x=>http(x[1])):[],accent:/^#[0-9a-f]{6}$/i.test(s.accent)?s.accent:t.accent};
  F.on=contrast('#111111',F.accent)>=contrast('#FFFFFF',F.accent)?'#111111':'#FFFFFF';
  F.does=services.length?(x=>x[0].toUpperCase()+x.slice(1))(listing(services.map((x,i)=>i?low(x.n):x.n)))+(city?' in '+city:'')+'.':t.label+(city?' in '+city:'')+'.';
  F.proof=[['In business',F.years],['License and insurance',F.cred],['Warranty',F.warranty]].filter(x=>x[1]);
  return F;
}

/* ---------- shared pieces: only behavior, no look ---------- */
const form=live=>`<form name="quote" method="POST" ${live?'data-netlify="true" netlify-honeypot="company"':''} novalidate>${live?'<input type="hidden" name="form-name" value="quote">':''}<p class="hp" aria-hidden="true"><label>Leave empty <input name="company" tabindex="-1" autocomplete="off"></label></p>
<div class="f"><label for="n">Name</label><input id="n" name="name" autocomplete="name" required aria-describedby="n-e"><span class="err" id="n-e"></span></div>
<div class="f"><label for="p">Phone</label><input id="p" name="phone" type="tel" autocomplete="tel" required aria-describedby="p-e"><span class="err" id="p-e"></span></div>
<div class="f w"><label for="m">What do you need done?</label><textarea id="m" name="message" rows="4" required aria-describedby="m-e"></textarea><span class="err" id="m-e"></span></div>
<div class="f w"><button type="submit">Send</button><p class="done" role="status"></p></div></form>`;
const script=live=>`<script>(function(){var d=document,f=d.querySelector('form'),out=d.querySelector('.done'),fs=[].slice.call(f.querySelectorAll('[required]'));
function bad(i){var v=i.value.trim(),m=!v?'Please fill this in.':i.type==='tel'&&v.replace(/\\D/g,'').length<10?'Enter a full phone number.':'';i.setAttribute('aria-invalid',!!m);d.getElementById(i.id+'-e').textContent=m;return!!m}
fs.forEach(function(i){i.addEventListener('blur',function(){if(i.value)bad(i)})});
f.addEventListener('submit',function(e){e.preventDefault();out.textContent='';var x=fs.filter(bad);if(x.length){x[0].focus();return}
${live?`out.textContent='Sending...';fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(f)).toString()}).then(function(r){if(!r.ok)throw 0;f.reset();out.textContent='Got it. We will be in touch.'}).catch(function(){out.textContent='That did not go through. Please call instead.'})`:`out.textContent='The form works. This is a preview, so nothing was sent.'`}})})();</script>`;
const BASE='*{box-sizing:border-box;margin:0}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}body{-webkit-font-smoothing:antialiased;overflow-wrap:break-word}img{display:block;width:100%;height:100%;object-fit:cover}ul,dl{list-style:none;padding:0}a{color:inherit}button,input,textarea{font:inherit;color:inherit;border-radius:0}button{cursor:pointer}h1,h2,h3{font-weight:inherit;text-wrap:balance}form{display:grid;grid-template-columns:1fr 1fr;gap:18px}.f{display:grid;gap:6px;align-content:start;min-width:0}.f input,.f textarea{width:100%;min-width:0}.w{grid-column:1/-1}.err{color:#A11B12;font-size:14px}.err:empty,.done:empty{display:none}.done{margin-top:10px}.hp{position:absolute;left:-9999px}.concept{padding:8px 16px;font-size:13px;line-height:1.4}iframe{border:0;display:block;width:100%}@media(max-width:560px){form{grid-template-columns:1fr}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}';
const call=(F,c='')=>F.phone?`<a class="${c}" href="${esc(F.tel)}">${esc(F.phone)}</a>`:'';
const size=(n,a,b,c)=>n.length<15?a:n.length<24?b:c;
const links=F=>F.social.map(x=>`<a href="${esc(x[1])}" rel="noopener">${x[0]}</a>`).join(' ');
const hrs=F=>F.hours.map(h=>`<li>${esc(h)}</li>`).join('');

/* A. Broadsheet: paper, ruled columns, serif headline, pull quote */
function A(F,live){
  const paper='#F5F1E6',ac=dark(F.accent,paper),quote=F.reviews[0];
  return{fonts:'Libre+Caslon+Display&family=Libre+Caslon+Text:ital@0;1&family=Public+Sans:wght@400;600',bar:`background:${paper};border-bottom:1px solid #1B1916`,
  css:`body{background:${paper};color:#1B1916;font:400 17px/1.6 "Public Sans",sans-serif}.p{max-width:1240px;margin:auto;padding:0 32px}:focus-visible{outline:2px solid ${ac};outline-offset:3px}
.ear{display:flex;justify-content:space-between;gap:8px 28px;flex-wrap:wrap;padding:14px 0;font-size:14px}.ear a{font-weight:600}
.mast{border-top:1px solid;border-bottom:5px double;padding:16px 0 20px;font:400 ${size(F.name,'clamp(52px,11vw,156px)','clamp(44px,8vw,112px)','clamp(38px,6vw,84px)')}/.98 "Libre Caslon Display",serif;letter-spacing:-.02em}
.front{display:grid;grid-template-columns:minmax(0,1fr) 290px;margin-top:28px}.lead{padding-right:32px}.lead h1{font:400 clamp(30px,3.7vw,52px)/1.12 "Libre Caslon Display",serif;margin-bottom:24px;max-width:21ch}.lead img{height:auto;aspect-ratio:16/10}.lead .sub{columns:2;column-gap:32px;margin-top:20px}
.side{border-left:1px solid;padding-left:28px}.side>*{padding:16px 0;border-bottom:1px solid}.side>:first-child{padding-top:0}.side>:last-child{border:0}h2{font:italic 400 18px/1.3 "Libre Caslon Text",serif;color:${ac};margin-bottom:4px}.side .tel{font:400 30px/1.2 "Libre Caslon Display",serif;text-decoration:none;white-space:nowrap}
.cols{border-top:1px solid;margin-top:40px;padding-top:26px;columns:${F.services.length>3?3:2} 260px;column-gap:56px;column-rule:1px solid #1B1916}.cols article{break-inside:avoid;padding-bottom:26px}.cols h3{font:400 27px/1.2 "Libre Caslon Display",serif}.cols .pr{font-weight:600}
.pull{border-top:5px double;border-bottom:1px solid;margin-top:20px;padding:40px 0;display:grid;grid-template-columns:170px minmax(0,1fr);gap:32px}.pull blockquote,.pull p{font:italic 400 clamp(25px,3.2vw,42px)/1.3 "Libre Caslon Text",serif}.pull cite{display:block;font:400 15px "Public Sans";margin-top:14px}
.back{display:grid;grid-template-columns:5fr 6fr;gap:56px;padding:48px 0 64px}.back h2.big{font:400 38px/1.15 "Libre Caslon Display",serif;color:inherit;margin-bottom:22px}.back img{height:auto;aspect-ratio:4/5}
.f label{font:italic 400 16px "Libre Caslon Text",serif}.f input,.f textarea{background:none;border:0;border-bottom:1px solid #1B1916;padding:9px 0}button{justify-self:start;background:#1B1916;color:${paper};border:0;padding:13px 30px}button:hover{background:${ac}}
footer{border-top:1px solid;padding:18px 0 40px;font-size:14px;display:flex;gap:8px 28px;flex-wrap:wrap;justify-content:space-between}
@media(max-width:820px){.p{padding:0 20px}.front,.back,.pull{grid-template-columns:minmax(0,1fr)}.lead{padding:0}.lead .sub{columns:1}.side{border-left:0;border-top:1px solid;padding:20px 0 0;margin-top:28px}.pull{gap:8px;padding:28px 0}.back{gap:36px}}`,
  body:`<div class="p"><div class="ear"><span>${esc(F.label)}${F.city?', '+esc(F.city):''}</span>${F.rating?`<span>${esc(F.rating)}</span>`:''}${call(F)}</div><div class="mast">${esc(F.name)}</div>
<main><section class="front"><div class="lead"><h1>${esc(F.head||F.does)}</h1>${F.pic(0,1200,750)}${F.sub?`<p class="sub">${esc(F.sub)}</p>`:''}</div>
<aside class="side">${F.phone?`<div><h2>Call or text</h2>${call(F,'tel')}</div>`:''}${F.hours.length?`<div><h2>Hours</h2><ul>${hrs(F)}</ul></div>`:''}${F.address?`<div><h2>Find us</h2><a href="${esc(F.maps)}" target="_blank" rel="noopener">${esc(F.address)}</a></div>`:''}${F.area?`<div><h2>Working in</h2>${esc(F.area)}</div>`:''}${F.proof.map(x=>`<div><h2>${x[0]}</h2>${esc(x[1])}</div>`).join('')}</aside></section>
${F.services.length?`<section class="cols" aria-label="Services">${F.services.map(s=>`<article><h3>${esc(s.n)}</h3>${s.d?`<p>${esc(s.d)}</p>`:''}${s.p?`<p class="pr">${esc(s.p)}</p>`:''}</article>`).join('')}</section>`:''}
${quote?`<section class="pull"><h2>From a customer</h2><blockquote>“${esc(quote.text)}”<cite>${esc(quote.name)}${quote.loc?', '+esc(quote.loc):''}</cite></blockquote></section>`:F.themes.length?`<section class="pull"><h2>What Google reviews keep saying</h2><p>${esc(listing(F.themes.map((x,i)=>i?low(x):x)))}.</p></section>`:''}
<section class="back" id="contact"><div>${F.pic(1,800,1000)}</div><div><h2 class="big">Write to ${esc(F.name)}</h2>${form(live)}</div></section></main>
<footer><span>${esc(F.name)}</span>${F.email?`<a href="mailto:${esc(F.email)}">${esc(F.email)}</a>`:''}${links(F)}${call(F)}</footer></div>`}}

/* B. Photo split: photos run down the left, the index stays put on the right */
function B(F,live){
  const bg=mix(dark(F.accent,'#FFFFFF'),'#101010',.62),lite=(c=>{for(let i=0;i<14&&contrast(c,bg)<4.8;i++)c=mix(c,'#FFFFFF',.14);return c})(F.accent);
  return{fonts:'Zilla+Slab:wght@500;600&family=Work+Sans:wght@400;500',bar:'background:#fff;color:#151515',
  css:`body{background:#fff;color:#151515;font:400 17px/1.55 "Work Sans",sans-serif}:focus-visible{outline:3px solid ${F.accent};outline-offset:2px}.s{display:grid;grid-template-columns:minmax(0,1.32fr) minmax(400px,1fr)}
.ph{display:grid;gap:6px;align-content:start}.ph>img{height:auto}.ph>img:first-child{height:calc(100vh - 36px);min-height:540px}.duo{display:grid;grid-template-columns:1.7fr 1fr;gap:6px}.duo img{height:420px}
.say{padding:64px 9% 64px 8%;font:500 clamp(27px,2.7vw,40px)/1.28 "Zilla Slab",serif}.say small{display:block;font:400 16px "Work Sans";margin-top:16px;color:#4A4A4A}.say+.say{padding-top:0}
.wr{padding:64px 9% 80px 8%}.wr h2{font:600 34px/1.15 "Zilla Slab",serif;margin-bottom:24px}.f label{font-weight:500}.f input,.f textarea{border:2px solid #151515;background:#fff;padding:12px}button{justify-self:start;border:0;background:${bg};color:#fff;padding:15px 34px;font-weight:500}button:hover{background:#151515}
.ix{background:${bg};color:#fff;display:flex;flex-direction:column;justify-content:flex-end}.st{position:sticky;bottom:0;min-height:${live?'100vh':'calc(100vh - 36px)'};padding:40px 44px 36px;display:flex;flex-direction:column;gap:26px}.st h1{font:600 ${size(F.name,'clamp(44px,5vw,76px)','clamp(38px,4vw,60px)','clamp(34px,3.3vw,48px)')}/1.02 "Zilla Slab",serif;letter-spacing:-.02em}.st .d{font-size:18px;max-width:34ch}
.ls li{border-top:1px solid rgba(255,255,255,.32);padding:11px 0;display:flex;justify-content:space-between;gap:20px}.ls li:last-child{border-bottom:1px solid rgba(255,255,255,.32)}.ls b{font:600 21px/1.3 "Zilla Slab",serif}.ls span{display:block;font-size:15px;opacity:.86}.hr{display:grid;grid-template-columns:104px 1fr;gap:8px 16px;font-size:16px}.hr dt{color:${lite}}
.go{margin-top:auto;display:flex;align-items:baseline;gap:8px 26px;flex-wrap:wrap}.go .tel{font:600 clamp(30px,2.9vw,42px)/1 "Zilla Slab",serif;color:${lite};text-decoration:none;white-space:nowrap}.go .tel:hover{text-decoration:underline;text-underline-offset:6px}
@media(max-height:780px){.st{padding:28px 40px;gap:18px}.ls li{padding:8px 0}}
@media(max-width:900px){.s{display:flex;flex-direction:column}.ix{order:0}.ph{display:contents}.ph>*{order:2}.ph>img:first-child{order:-1;height:52vh;min-height:300px}.st{position:static;min-height:0;padding:32px 20px}.duo{margin-top:6px}.duo img{height:230px}.say,.wr{padding:44px 20px}}`,
  body:`<main class="s"><div class="ph">${F.pic(0,1300,1400)}${F.head||F.themes.length||F.rating?`<div class="say">${esc(F.head||(F.themes.length?listing(F.themes.map((x,i)=>i?low(x):x))+'.':F.rating+'.'))}${!F.head&&F.themes.length?`<small>What Google reviews mention${F.rating?`. ${esc(F.rating)}.`:'.'}</small>`:''}</div>`:''}${F.reviews.slice(0,2).map(r=>`<div class="say">“${esc(r.text)}”<small>${esc(r.name)}${r.loc?', '+esc(r.loc):''}</small></div>`).join('')}
<div class="duo">${F.pic(1,900,800)}${F.pic(2,600,800)}</div><section class="wr" id="contact"><h2>Tell us about the job</h2>${form(live)}</section></div>
<div class="ix"><div class="st"><div><h1>${esc(F.name)}</h1></div><p class="d">${esc(F.sub||F.label+(F.city?' in '+F.city:''))}</p>
${F.services.length?`<ul class="ls" aria-label="Services">${F.services.map(s=>`<li><div><b>${esc(s.n)}</b>${s.d&&F.services.length<6?`<span>${esc(s.d)}</span>`:''}</div>${s.p?`<div>${esc(s.p)}</div>`:''}</li>`).join('')}</ul>`:''}
<dl class="hr">${F.hours.length?`<dt>Hours</dt><dd><ul>${hrs(F)}</ul></dd>`:''}${F.area?`<dt>Area</dt><dd>${esc(F.area)}</dd>`:''}${F.address?`<dt>Address</dt><dd><a href="${esc(F.maps)}" target="_blank" rel="noopener">${esc(F.address)}</a></dd>`:''}${F.proof.map(x=>`<dt>${x[0].replace(' and insurance','')}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>
<div class="go">${call(F,'tel')}<a href="#contact">Send a message</a>${links(F)}</div></div></div></main>`}}

/* C. Index table: hairlines, oversized left type, everything is a row */
function C(F,live){
  const ac=dark(F.accent,'#FFFFFF'),price=F.services.some(s=>s.p);
  const row=(k,v)=>v?`<div class="r"><dt>${k}</dt><dd>${v}</dd></div>`:'';
  return{fonts:'Archivo:wght@400;500;600',bar:'background:#fff;border-bottom:1px solid #111',
  css:`body{background:#fff;color:#111;font:400 17px/1.45 Archivo,sans-serif;font-variant-numeric:tabular-nums}main,header,footer{padding:0 28px}:focus-visible{outline:2px solid ${ac};outline-offset:3px}
header{display:grid;grid-template-columns:repeat(12,1fr);gap:20px;padding-top:16px;padding-bottom:16px}header :first-child{grid-column:span 6;font-weight:600}header :nth-child(2){grid-column:span 3}header :last-child{grid-column:10/-1}header a{text-decoration:none;font-weight:600}
h1{font-weight:500;font-size:${F.head?'clamp(44px,8vw,124px)':'clamp(54px,14.2vw,236px)'};line-height:.88;letter-spacing:-.055em;margin:9vh 0 5vh -.05em;max-width:${F.head?'14ch':'none'}}h1 span{display:block}h1 span+span{color:${ac}}
.r,.t{display:grid;grid-template-columns:repeat(12,1fr);gap:20px;border-top:1px solid #111;padding:15px 0 17px}.r dt{grid-column:span 3}.r dd{grid-column:4/-1;max-width:60ch}.t{align-items:baseline}.t h3{grid-column:span 6;font-size:clamp(25px,3.1vw,46px);font-weight:500;letter-spacing:-.035em;line-height:1.06}.t p{grid-column:7/${price?'11':'-1'};max-width:46ch}.t b{grid-column:11/-1;text-align:right;font-weight:500}.t:hover h3{color:${ac}}
.im{display:grid;grid-template-columns:repeat(12,1fr);gap:20px;padding:56px 0}.im img{grid-column:4/-1;height:auto;aspect-ratio:21/10}
.big{font-size:clamp(34px,6vw,96px);font-weight:500;letter-spacing:-.05em;line-height:1;text-decoration:none;white-space:nowrap}.big:hover{color:${ac}}.r blockquote+blockquote{margin-top:16px}
.f label{font-weight:500}.f input,.f textarea{border:1px solid #111;background:#fff;padding:11px}button{justify-self:start;background:#111;color:#fff;border:0;padding:13px 44px 13px 14px;text-align:left}button:hover{background:${ac}}form{max-width:680px}footer{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;border-top:1px solid;margin:56px 28px 0;padding:14px 0 32px}
@media(max-width:760px){main,header{padding-left:18px;padding-right:18px}header{display:flex;flex-wrap:wrap;gap:2px 20px}header :first-child{width:100%}h1{margin:44px 0 36px}.r,.t{grid-template-columns:1fr;gap:5px}.r dt,.r dd,.t h3,.t p,.t b{grid-column:1;text-align:left}.r dt{font-weight:600}.im{padding:32px 0;margin-right:-18px}.im img{grid-column:2/-1;aspect-ratio:4/3}footer{margin:40px 18px 0}}`,
  body:`<header><div>${esc(F.name)}</div><div>${esc(F.city)}</div><div>${call(F)}</div></header><main><h1>${F.head?esc(F.head):`<span>${esc(F.label)}</span>${F.city?`<span>${esc(F.city)}</span>`:''}`}</h1>
${F.sub?`<dl>${row('About',esc(F.sub))}</dl>`:''}<section aria-label="Services">${F.services.map(s=>`<div class="t"><h3>${esc(s.n)}</h3>${s.d?`<p>${esc(s.d)}</p>`:''}${s.p?`<b>${esc(s.p)}</b>`:''}</div>`).join('')}</section>
<div class="im">${F.pic(0,1500,714)}</div>
<dl>${row('Hours',F.hours.length?`<ul>${hrs(F)}</ul>`:'')}${row('Area',esc(F.area))}${row('Address',F.address&&`<a href="${esc(F.maps)}" target="_blank" rel="noopener">${esc(F.address)}</a>`)}${row('Google rating',esc(F.rating.replace(' on Google','')))}${row('Reviews mention',esc(F.themes.join(', ')))}${row('Customers',F.reviews.slice(0,3).map(r=>`<blockquote>“${esc(r.text)}” ${esc(r.name)}${r.loc?', '+esc(r.loc):''}</blockquote>`).join(''))}${F.proof.map(x=>row(x[0],esc(x[1]))).join('')}${row('Email',F.email&&`<a href="mailto:${esc(F.email)}">${esc(F.email)}</a>`)}${row('Phone',call(F,'big'))}</dl>
<div class="r" id="contact"><h2 style="grid-column:span 3">Message</h2><div style="grid-column:4/-1" class="fm">${form(live)}</div></div></main><footer><span>${esc(F.name)}</span>${links(F)}<a href="#">Top</a></footer><style>@media(max-width:760px){#contact>*{grid-column:1!important}}</style>`}}

/* D. Trade sheet: phone and map first, concrete bands, condensed headers, mono details */
function D(F,live){
  const cem='#D5D3CB',off='#EFEDE6',em=(Math.max(F.phone.length,12)*.43).toFixed(2);
  const cell=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'';
  return{fonts:'Big+Shoulders+Display:wght@800&family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400;600',bar:`background:${F.accent};color:${F.on};font-family:"IBM Plex Mono",monospace`,
  css:`body{background:${off};color:#141414;font:400 17px/1.5 "IBM Plex Sans",sans-serif}:focus-visible{outline:4px solid #141414;outline-offset:2px;box-shadow:0 0 0 2px #fff}h1,h2,.num{font-family:"Big Shoulders Display",Impact,sans-serif;font-weight:800;text-transform:uppercase;line-height:.9}.m,dt,.f label,.li{font-family:"IBM Plex Mono",monospace}
.top{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);background:${cem};border-bottom:10px solid #141414}.cl{padding:30px 32px 34px;display:flex;flex-direction:column;justify-content:space-between;gap:26px}.num{display:block;font-size:min(168px,calc((60vw - 64px)/${em}));letter-spacing:-.01em;text-decoration:none;white-space:nowrap}.num:hover{background:${F.accent};color:${F.on}}.map{min-height:330px;position:relative;background:#BDBAB0}.map iframe{height:100%;position:absolute;inset:0}.ad{display:flex;justify-content:space-between;gap:6px 24px;flex-wrap:wrap}
.nm{background:#141414;color:${off};padding:34px 32px 30px}.nm h1{font-size:${size(F.name,'clamp(64px,13vw,210px)','clamp(52px,9.5vw,150px)','clamp(44px,7.4vw,116px)')}}.nm p{margin-top:16px;max-width:56ch;font-size:19px}
.jb{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)}.jb>img{min-height:420px;filter:grayscale(1) contrast(1.15)}.wk{padding:36px 32px}h2{font-size:clamp(40px,5vw,72px);margin-bottom:18px}.li{border-top:3px solid #141414;padding:12px 0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 20px}.li:last-child{border-bottom:3px solid #141414}.li b{font-size:19px;font-weight:600}.li span{grid-column:1/-1;font:400 16px/1.5 "IBM Plex Sans"}
.fx{background:#141414;display:flex;flex-wrap:wrap;gap:3px;padding:3px 0}.fx>div{background:${cem};flex:1 1 230px;padding:18px 32px 22px}dt{font-size:14px;margin-bottom:5px}dd{font-weight:600;font-size:18px}
.sheet{padding:48px 32px 60px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:32px}.f input,.f textarea{border:3px solid #141414;background:#fff;padding:12px}button{background:${F.accent};color:${F.on};border:3px solid #141414;padding:13px 36px;font:600 18px "IBM Plex Mono",monospace;justify-self:start}button:hover{background:#141414;color:#fff}
footer{background:#141414;color:${off};padding:18px 32px 80px;display:flex;gap:8px 28px;flex-wrap:wrap;font:400 14px "IBM Plex Mono",monospace}.bar{display:none}
@media(max-width:820px){.top,.jb,.sheet{grid-template-columns:minmax(0,1fr)}.cl,.nm,.wk{padding-left:18px;padding-right:18px}.num{font-size:calc((100vw - 36px)/${em})}.map{min-height:210px}.jb>img{min-height:0;height:250px;order:2}.fx>div{padding:14px 18px;flex-basis:100%}.sheet{padding:36px 18px 48px;gap:0}footer{padding:18px 18px 90px}${F.phone?`.bar{display:block;position:fixed;left:0;right:0;bottom:0;background:${F.accent};color:${F.on};border-top:3px solid #141414;text-align:center;padding:15px;font:600 18px "IBM Plex Mono",monospace;text-decoration:none}`:''}}`,
  body:`<section class="top" aria-label="Phone and map"><div class="cl"><p class="m">${esc(F.label)}${F.area?'. '+esc(F.area):''}</p>${call(F,'num')}<p class="m ad"><span>${esc(F.address||F.city)}</span><a href="${esc(F.maps)}" target="_blank" rel="noopener">Open in Google Maps</a></p></div><div class="map"><iframe title="Map of ${esc(F.address||F.city)}" src="${esc(F.embed)}" loading="lazy" referrerpolicy="no-referrer"></iframe></div></section>
<main><section class="nm"><h1>${esc(F.name)}</h1>${F.head||F.sub?`<p>${esc([F.head,F.sub].filter(Boolean).join(' '))}</p>`:''}</section>
<section class="jb">${F.pic(0,900,1000)}<div class="wk"><h2>Work we take</h2>${F.services.map(s=>`<div class="li"><b>${esc(s.n)}</b>${s.p?`<b>${esc(s.p)}</b>`:''}${s.d?`<span>${esc(s.d)}</span>`:''}</div>`).join('')}</div></section>
<dl class="fx">${cell('Hours',F.hours.length?`<ul>${hrs(F)}</ul>`:'')}${cell('Google',esc(F.rating.replace(' on Google','')))}${cell('Reviews mention',esc(F.themes.join(', ')))}${F.proof.map(x=>cell(x[0],esc(x[1]))).join('')}${F.reviews.slice(0,2).map(r=>cell(esc(r.name),'“'+esc(r.text)+'”')).join('')}</dl>
<section class="sheet" id="contact"><h2>Job request</h2>${form(live)}</section></main><footer><span>${esc(F.name)}</span>${F.email?`<a href="mailto:${esc(F.email)}">${esc(F.email)}</a>`:''}${links(F)}</footer>${F.phone?`<a class="bar" href="${esc(F.tel)}">Call ${esc(F.phone)}</a>`:''}`}}

const MAKE={A,B,C,D};
window.generateSite=function(lead,opt={}){
  const live=!!opt.live,F=facts(lead,live),k=layoutOf(lead),x=MAKE[k](F,live);
  return`<!DOCTYPE html>
<html lang="en" data-layout="${k}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(F.name)} | ${esc(F.label)}${F.city?' in '+esc(F.city):''}</title>
<meta name="description" content="${esc(F.sub||F.does)}">
${live?'':'<meta name="robots" content="noindex,nofollow">'}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=${x.fonts.replace(/&/g,'&amp;')}&amp;display=swap" rel="stylesheet">
<style>${BASE}
.concept{${x.bar}}
${x.css}</style>
</head>
<body>
${live?'':`<p class="concept">Sample design for ${esc(F.name)}, not their official site. Draft wording and stock photos.</p>`}
${x.body}
${script(live)}
</body>
</html>`;
};
})();
