/* Turns one lead into one self-contained client website (index.html as a string). */
(function(){
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const hex=a=>'#'+a.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>hex(rgb(a).map((v,i)=>v+(rgb(b)[i]-v)*t));
const lum=h=>{const[r,g,b]=rgb(h).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
const contrast=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return(x+.05)/(y+.05)};
const img=(id,w,h)=>`https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=75&w=${w}${h?'&h='+h:''}`;
const http=u=>/^https?:\/\//i.test(u||'')?u:'';

window.escHtml=esc;
window.parseReviews=t=>String(t||'').split('\n').map(l=>l.split('|').map(s=>s.trim())).filter(a=>a.length>=3&&a[2]).map(a=>({name:a[0],loc:a[1],text:a.slice(2).join('|')}));

window.lines=t=>String(t||'').split('\n').map(x=>x.trim()).filter(Boolean);
/* Starting content. Facts come only from the research brief; anything not found stays blank. */
window.siteDefaults=function(lead){
  const t=TRADES[lead.trade]||TRADES.roofing, r=lead.research||{}, city=(lead.city||'your area').split(',')[0].trim()||'your area';
  const services=lines(r.services).slice(0,4).map(l=>{const[n,d]=l.split('|').map(x=>x.trim()),m=t.services.find(x=>x[0].toLowerCase()===n.toLowerCase());
    return[n,d||(m?m[1]:`${n} in ${city}. Tell us what you need and we will talk through the job and the price.`),m?m[2]:t.label]});
  return {accent:/^#[0-9a-f]{6}$/i.test(r.accent)?r.accent:t.accent,pill:t.pill,head:t.head.join('\n'),sub:t.sub.replace('{city}',city),
    services:(services.length?services:t.services).map(x=>x.join(' | ')).join('\n'),reviews:'',
    years:r.years||'',jobs:'',warranty:r.warranty||'',happy:'',cred:r.cred||'',instagram:'',facebook:'',verified:false};
};
window.siteFor=lead=>Object.assign(siteDefaults(lead),lead.site||{});

window.generateSite=function(lead,opt={}){
  const live=!!opt.live, t=TRADES[lead.trade]||TRADES.roofing, s=siteFor(lead);
  const city=(lead.city||'your area').split(',')[0].trim()||'your area', name=lead.name||'Your Business';
  const hoods=String(lead.hoods||'').split(',').map(x=>x.trim()).filter(Boolean);
  const area=hoods.length?hoods.slice(0,4).join(', '):city+' and nearby';
  const ac=/^#[0-9a-f]{6}$/i.test(s.accent)?s.accent:t.accent;
  let lite=ac; for(let i=0;i<12&&contrast(lite,'#262626')<5;i++)lite=mix(lite,'#FFFFFF',.14);
  const on=contrast('#0D0D0D',ac)>=contrast('#FFFFFF',ac)?'#0D0D0D':'#FFFFFF';
  const deep=mix(ac,'#0D0D0D',.6), deeper=mix(ac,'#0D0D0D',.82);
  const word=name.toLowerCase(), tel='tel:'+String(lead.phone||'').replace(/[^\d+]/g,'');
  const P=t.photos, alt=i=>esc((P[i][1]||t.label).replace(/^./,c=>c.toUpperCase()));
  const services=s.services.split('\n').filter(x=>x.trim()).slice(0,4).map(l=>l.split('|').map(x=>x.trim()));
  const reviews=parseReviews(s.reviews), R=lead.research||{}, themes=lines(R.themes), hours=lines(R.hours);
  const used=new Set(), shot=v=>{let i=t.services.findIndex((x,j)=>!used.has(j)&&x[0].toLowerCase()===v[0].toLowerCase());if(i<0){const named=services.map(y=>t.services.findIndex(x=>x[0].toLowerCase()===y[0].toLowerCase()));i=[0,1,2,3].find(j=>!used.has(j)&&!named.includes(j));if(i===undefined)i=[0,1,2,3].find(j=>!used.has(j))||0}used.add(i);return i}, shots=services.map(shot);
  const maps='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(name+' '+(lead.address||lead.city||''));
  const btn=(label,href,cls='')=>`<a class="btn ${cls}" href="${esc(href)}"><span>${esc(label)}</span><i aria-hidden="true">↗</i></a>`;
  const eye=x=>`<p class="eye">${esc(x)}</p>`;
  const check='<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 8.5 6 12.5 14 3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const icons=['<path d="M3 11 12 4l9 7M6 10v10h12V10"/>','<path d="m14 6 4 4M4 20l10-10 4 4L8 24M13 5l3-3 6 6-3 3z" transform="translate(0 -2)"/>','<path d="M4 4h16v5H4zM12 9v5M9 14h6v7H9z"/>','<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'];
  const trust=[t.label,...services.map(v=>v[0]),...(hoods.length?hoods:[city])];
  const tr=trust.map(x=>`<li>${esc(x)}</li>`).join('');
  const rev=r=>`<li class="rev"><div class="who"><span class="av" aria-hidden="true">${esc(r.name.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase())}</span><div><b>${esc(r.name)}</b><small class="mono">${esc(r.loc)}</small></div><span class="stars" role="img" aria-label="5 out of 5 stars">★★★★★</span></div><p>${esc(r.text)}</p></li>`;
  const rowA=reviews.filter((_,i)=>i%2===0), rowB=reviews.filter((_,i)=>i%2===1);
  const fill=a=>{if(!a.length)return[];let o=[...a];while(o.length<5)o=o.concat(a);return o};
  const row=(a,c,f=rev)=>a.length?`<div class="track ${c}"><ul>${fill(a).map(f).join('')}</ul><ul aria-hidden="true">${fill(a).map(f).join('')}</ul></div>`:'';
  const theme=x=>`<li class="rev"><span class="mono" style="color:var(--lite)">From Google reviews</span><p class="th">${esc(x)}</p></li>`;
  const faqs=[...t.faqs,['What areas do you cover?',`We work in ${area}. If you are just outside that, call and ask.`],['How do I get a price?',`Send the form below or call${lead.phone?' '+lead.phone:''}. We will ask a few questions, look at the job, and put the price in writing.`]];
  const dates=['Guide','Checklist','Advice'];
  const post=(p,i,c)=>`<article class="post ${c} rv"><img src="${img(P[6+i][0],i?700:1100,i?420:900)}" alt="${alt(6+i)}" loading="lazy"><div class="pt"><span class="chip mono">${dates[i]} / 2 min read</span><h3>${esc(p[0])}</h3><p>${esc(p[1])}</p><button class="more" type="button" data-post="post${i}" aria-haspopup="dialog">Read more <i aria-hidden="true">→</i></button></div></article>`;
  const stat=(v,l)=>v?`<div class="stat"><b data-count="${esc(v)}">${esc(v)}</b><span class="mono">${esc(l)}</span></div>`:'';
  const socials=live?[['IG','Instagram',s.instagram],['FB','Facebook',s.facebook]].filter(x=>http(x[2])).map(x=>`<a class="soc mono" href="${esc(x[2])}" aria-label="${x[1]}" rel="noopener">${x[0]}</a>`).join(''):'<span class="soc mono" title="Instagram">IG</span><span class="soc mono" title="Facebook">FB</span>';
  const desc=`${t.label} in ${city}. ${s.sub}`;

return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} | ${esc(t.label)} in ${esc(city)}</title>
<meta name="description" content="${esc(desc)}">
${live?'':'<meta name="robots" content="noindex,nofollow">'}
<meta name="theme-color" content="#0D0D0D">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Mono&family=Plus+Jakarta+Sans:wght@500;600&display=swap" rel="stylesheet">
<style>
:root{--ink:#0D0D0D;--up:#262626;--ac:${ac};--lite:${lite};--deep:${deep};--deeper:${deeper};--on:${on};--page:#FAFAFA;--sec:#EDEDED;--body:#D9D9D9;--mute:#4D4D4D}
*{box-sizing:border-box;margin:0;border-radius:0}
html{scroll-behavior:smooth;scroll-padding-top:84px}
body{font:500 16px/1.55 "Plus Jakarta Sans",system-ui,sans-serif;background:var(--page);color:var(--ink);-webkit-font-smoothing:antialiased;overflow-x:hidden}
img{display:block;width:100%;height:100%;object-fit:cover}ul{list-style:none;padding:0}a{color:inherit;text-decoration:none}button,input,textarea,select{font:inherit;color:inherit}
:focus-visible{outline:3px solid var(--lite);outline-offset:3px}.lightsec :focus-visible{outline-color:var(--ink)}
.mono,.eye{font:400 12px/1.4 "DM Mono",ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em}
.wrap{max-width:1280px;margin:auto;padding:0 32px}.sec{padding:112px 0}
h1{font-size:clamp(42px,5.7vw,72px);font-weight:500;letter-spacing:-.04em;line-height:1.05}h1 span{display:block}
h2{font-size:clamp(30px,3.2vw,40px);font-weight:600;letter-spacing:-.03em;line-height:1.15;text-wrap:balance}h3{font-size:22px;font-weight:600;letter-spacing:-.02em;line-height:1.25}
.eye{display:inline-block;background:var(--ink);color:#fff;padding:6px 12px;border-radius:10px;margin-bottom:20px}
.btn{display:inline-flex;align-items:stretch;border:0;cursor:pointer;font-weight:600;background:none;padding:0}
.btn span,.btn i{display:flex;align-items:center;transition:background .25s,color .25s}.btn span{padding:0 22px;min-height:52px;background:var(--ac);color:var(--on)}.btn i{width:52px;justify-content:center;font-style:normal;background:var(--ink);color:#fff}
.btn:hover span{background:var(--ink);color:#fff}.btn:hover i{background:var(--ac);color:var(--on)}
.btn.inv i{background:#fff;color:var(--ink)}.btn.inv:hover span{background:#fff;color:var(--ink)}.btn.inv:hover i{background:var(--ac);color:var(--on)}
.btn.blk span{background:var(--ink);color:#fff}.btn.blk i{background:var(--ac);color:var(--on)}.btn.blk:hover span{background:var(--ac);color:var(--on)}.btn.blk:hover i{background:var(--ink);color:#fff}
.concept{background:var(--lite);color:#0D0D0D;text-align:center;padding:9px 16px}
header{position:sticky;top:0;z-index:20;background:var(--ink);color:#fff}
nav{display:flex;align-items:center;gap:36px;height:76px}.logo{font-size:22px;font-weight:600;letter-spacing:-.04em;margin-right:auto}.logo sup,.big sup{font-size:.5em;color:var(--lite);margin-left:3px}
.links{display:flex;gap:32px;align-items:center}.links a:not(.btn){color:var(--body);padding:8px 0}.links a:not(.btn):hover{color:#fff}.links .btn span{min-height:44px}.links .btn i{width:44px}
.burger{display:none;width:48px;height:48px;border:0;background:var(--up);cursor:pointer;position:relative}.burger span{position:absolute;left:14px;width:20px;height:2px;background:#fff;transition:.25s}.burger span:first-child{top:19px}.burger span:last-child{top:27px}.burger[aria-expanded=true] span:first-child{top:23px;transform:rotate(45deg)}.burger[aria-expanded=true] span:last-child{top:23px;transform:rotate(-45deg)}
.hero{position:relative;min-height:90vh;min-height:90svh;background:var(--ink);color:#fff;display:flex;flex-direction:column;isolation:isolate}
.hero>img{position:absolute;inset:0;z-index:-2}.hero:after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,rgba(13,13,13,.94) 0,rgba(13,13,13,.76) 42%,rgba(13,13,13,.3) 100%)}
.hg{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:56px;align-items:center;padding-top:72px;padding-bottom:56px;width:100%}
.pill{display:inline-flex;align-items:center;gap:9px;background:var(--ink);padding:8px 14px;border-radius:10px;margin-bottom:26px}.pill:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--ac)}
.hero .lead{max-width:30em;margin:26px 0 36px;color:var(--body);font-size:17px}
.glass{display:grid;gap:12px}.glass div{background:rgba(13,13,13,.45);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.1);padding:20px 22px}.glass .mono{color:var(--lite)}.glass b{display:block;font-size:20px;font-weight:600;letter-spacing:-.02em;margin-top:8px;overflow-wrap:anywhere}
.ticker{overflow:hidden;border-top:1px solid rgba(255,255,255,.1);padding:22px 0;display:flex}.ticker ul{display:flex;flex:none;animation:slide 38s linear infinite}.ticker li{font-size:20px;font-weight:600;letter-spacing:-.02em;white-space:nowrap;padding:0 36px;opacity:.3}
@keyframes slide{to{transform:translateX(-100%)}}
.about{display:grid;grid-template-columns:1.05fr 1fr;gap:80px;align-items:center}.aph{position:relative;height:540px}.stats{position:absolute;left:0;bottom:0;display:flex}.stat{background:rgba(13,13,13,.78);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#fff;padding:24px 28px;min-width:160px}.stat+.stat{border-left:1px solid rgba(255,255,255,.14)}.stat b{display:block;font-size:44px;font-weight:500;letter-spacing:-.04em;line-height:1.1;font-variant-numeric:tabular-nums}.stat span{color:var(--body)}
.about p:not(.eye){color:var(--mute);margin:22px 0 34px;max-width:34em}
.split{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:end;margin-bottom:48px}.split>p{color:var(--mute);max-width:32em;justify-self:end}
.svcs{display:grid;grid-template-columns:1fr 1fr;gap:16px}.svc{background:var(--ink);color:#fff;display:grid;grid-template-columns:42% 1fr;min-height:290px}.svc .ph{position:relative;overflow:hidden}.svc .ph img{position:absolute;inset:0;transition:transform .6s ease-out}.svc:hover img{transform:scale(1.05)}.ico{position:absolute;left:0;top:0;width:48px;height:48px;background:var(--ac);color:var(--on);display:grid;place-items:center}.ico svg{width:22px;fill:none;stroke:currentColor;stroke-width:1.8}
.svc .tx{padding:28px 26px;display:flex;flex-direction:column}.svc p{color:var(--body);font-size:15px;margin:12px 0 22px}.svc .mono{margin-top:auto;border-top:1px solid rgba(255,255,255,.14);padding-top:16px;color:var(--lite)}
.bento{display:grid;grid-template-columns:1fr 1.35fr 1fr;grid-template-rows:auto auto;gap:16px}.tile{padding:32px;color:#fff;background:var(--ink);display:flex;flex-direction:column;min-height:236px}.tile .mono{color:var(--lite)}.tall{grid-row:span 2;background:linear-gradient(165deg,var(--deep),var(--deeper) 55%,var(--ink))}.num{font-size:104px;font-weight:500;letter-spacing:-.06em;line-height:1;margin-top:auto}.tile>p:last-child:not(.mono){color:var(--body);margin-top:12px}.chk{grid-row:span 2}.chk ul{margin:26px 0 34px;display:grid;gap:0}.chk li{display:flex;gap:14px;align-items:center;padding:16px 0;border-top:1px solid rgba(255,255,255,.14)}.chk li svg{color:var(--lite);flex:none}.chk .btn{margin-top:auto;align-self:flex-start}.stripe{background:repeating-linear-gradient(135deg,transparent 0 14px,rgba(255,255,255,.035) 14px 28px),var(--ink)}.stripe .num{font-size:72px}.badge svg{width:56px;color:var(--lite);margin:auto 0 18px}
.hrs{margin-top:auto;display:grid;gap:10px;font-size:17px}.rev p.th{font-size:24px;font-weight:600;letter-spacing:-.02em;line-height:1.25;color:#fff;min-height:2.5em;margin-top:22px}.svc:last-child:nth-child(odd){grid-column:1/-1}
.revs{overflow:hidden;background:var(--sec)}.revs .hd{text-align:center}.tilt{transform:rotate(-3deg);margin:56px -40px 24px;display:grid;gap:16px}.track{display:flex;overflow:hidden}.track ul{display:flex;flex:none;gap:16px;padding-right:16px;animation:slide 60s linear infinite}.track.b ul{animation-direction:reverse}.tilt:hover ul,.tilt:focus-within ul,.ticker:hover ul{animation-play-state:paused}
.rev{width:380px;background:var(--ink);color:#fff;padding:26px}.who{display:flex;align-items:center;gap:12px}.av{width:44px;height:44px;border-radius:50%;background:var(--deep);display:grid;place-items:center;font-size:14px;font-weight:600;flex:none}.who b{display:block;font-weight:600;line-height:1.3}.who small{color:var(--body)}.stars{margin-left:auto;color:var(--lite);font-size:13px;letter-spacing:2px}.rev p{color:var(--body);margin-top:18px;min-height:4.65em}
.posts{display:grid;grid-template-columns:1.2fr 1fr;grid-template-rows:1fr 1fr;gap:16px}.post{background:var(--ink);color:#fff;display:grid;grid-template-columns:42% 1fr;overflow:hidden}.post.lg{grid-row:span 2;grid-template-columns:1fr;grid-template-rows:minmax(280px,1fr) auto}.post img{min-height:100%;height:0}.pt{padding:28px;display:flex;flex-direction:column;align-items:flex-start}.lg h3{font-size:28px}.chip{background:var(--up);padding:6px 10px;margin-bottom:18px}.post p{color:var(--body);font-size:15px;margin:12px 0 20px}.more{background:none;border:0;padding:8px 0;cursor:pointer;font-weight:600;color:var(--lite);margin-top:auto}.more i{display:inline-block;font-style:normal;transition:transform .25s;margin-left:6px}.more:hover i{transform:translateX(8px)}
dialog{margin:auto;border:0;background:var(--ink);color:#fff;max-width:620px;width:calc(100% - 32px);padding:44px}dialog::backdrop{background:rgba(13,13,13,.72)}dialog p{color:var(--body);margin:16px 0 0}dialog .btn{margin-top:30px}
.faq{display:grid;gap:8px;margin-top:44px}.faq details{background:var(--ink);color:#fff}.faq summary{display:flex;justify-content:space-between;gap:20px;align-items:center;cursor:pointer;padding:26px 30px;font-size:20px;font-weight:600;letter-spacing:-.02em;list-style:none}.faq summary::-webkit-details-marker{display:none}.faq summary i{font-style:normal;font-size:28px;font-weight:500;line-height:1;color:var(--lite);transition:transform .25s}.faq details[open] summary i{transform:rotate(45deg)}.faq details p{padding:0 30px 30px;color:var(--body);max-width:46em}
.contact{background:var(--sec)}.cg{display:grid;grid-template-columns:1fr 1.1fr;gap:72px}.cg .call{display:inline-block;font-size:28px;font-weight:600;letter-spacing:-.03em;margin-top:26px;border-bottom:3px solid var(--ac)}.cg>div>p:not(.eye){color:var(--mute);margin-top:18px;max-width:30em}
form{display:grid;grid-template-columns:1fr 1fr;gap:18px}.f{display:grid;gap:7px;align-content:start}.f.w{grid-column:1/-1}.f input,.f textarea{background:var(--page);border:1px solid #767676;padding:14px;width:100%}.f [aria-invalid=true]{border:2px solid #B42318}.err{color:#B42318;font-size:14px;min-height:20px}.done{grid-column:1/-1;font-weight:600;min-height:24px}.hp{position:absolute;left:-9999px}
footer{background:var(--ink);color:#fff;padding:96px 0 32px}.big{font-size:clamp(44px,8vw,100px);font-weight:600;letter-spacing:-.06em;line-height:1;overflow-wrap:anywhere}.big sup{color:transparent;-webkit-text-stroke:1.5px var(--lite);vertical-align:super}.ft{display:grid;grid-template-columns:1.3fr 1.2fr .9fr;gap:56px;margin-top:64px}.ft p{color:var(--body);margin-bottom:24px;max-width:24em}.socs{display:flex;gap:8px;margin-bottom:28px}.soc{min-width:48px;height:48px;padding:0 12px;background:var(--up);display:grid;place-items:center}a.soc:hover{background:var(--ac);color:var(--on)}.cc{display:grid;gap:8px;align-content:start}.cc>*{background:var(--up);padding:16px 18px;overflow-wrap:anywhere}.cc .mono{display:block;color:var(--lite);margin-bottom:4px}.fl{columns:2;align-self:start}.fl a{display:block;padding:7px 0;color:var(--body)}.fl a:hover{color:#fff}.copy{border-top:1px solid rgba(255,255,255,.14);margin-top:64px;padding-top:26px;color:#A6A6A6;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
.js .rv{opacity:0;transform:translateY(24px);transition:opacity .6s ease-out,transform .6s ease-out}.js .rv.in{opacity:1;transform:none}
@media(max-width:1080px){.svcs{grid-template-columns:1fr}.bento{grid-template-columns:1fr 1fr}.about,.cg{gap:44px}.ft{grid-template-columns:1fr 1fr}}
@media(max-width:900px){.sec{padding:80px 0}.burger{display:block}.links{display:none;position:absolute;left:0;right:0;top:76px;background:var(--ink);flex-direction:column;align-items:stretch;gap:0;padding:8px 32px 32px;border-top:1px solid rgba(255,255,255,.14)}.links.open{display:flex}.links a:not(.btn){padding:16px 0;font-size:20px;border-bottom:1px solid rgba(255,255,255,.14)}.links .btn{margin-top:24px}.links .btn span{flex:1}.hg{grid-template-columns:1fr;gap:40px}.hero:after{background:rgba(13,13,13,.74)}.about,.split,.cg,.posts{grid-template-columns:1fr}.posts{grid-template-rows:none}.split{gap:18px}.split>p{justify-self:start}}
@media(max-width:600px){.wrap{padding:0 20px}.hg{padding-top:56px;padding-bottom:44px}.links{padding:8px 20px 28px}.aph{height:420px}.stat{min-width:0;padding:18px 20px}.stat b{font-size:34px}.svc,.post,.post.lg{grid-template-columns:1fr;grid-template-rows:none}.svc .ph{height:210px}.post img,.post.lg img{height:210px;min-height:0}.bento{grid-template-columns:1fr}.tall{min-height:320px}.rev{width:300px}.faq summary{padding:22px 20px;font-size:18px}.faq details p{padding:0 20px 24px}form,.ft{grid-template-columns:1fr}dialog{padding:28px}.tilt{margin-left:-20px;margin-right:-20px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*:before,*:after{animation:none!important;transition:none!important}.js .rv{opacity:1;transform:none}.track,.ticker{overflow-x:auto}.track ul[aria-hidden],.ticker ul[aria-hidden]{display:none}}
</style>
</head>
<body>
<script>document.documentElement.className='js'</script>
${live?'':`<p class="concept mono">Concept design for ${esc(name)}. Not their official site. Wording is a draft for the owner to approve.</p>`}
<header><nav class="wrap" aria-label="Main">
<a class="logo" href="#top">${esc(word)}<sup>©</sup></a>
<button class="burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="links"><span></span><span></span></button>
<div class="links" id="links"><a href="#about">About</a><a href="#services">Services</a><a href="#blog">Blog</a><a href="#contact">Contact</a>${btn('Get in touch','#contact','inv')}</div>
</nav></header>
<main id="top">
<section class="hero">
<img src="${img(P[0][0],1900)}" alt="${alt(0)}" fetchpriority="high">
<div class="hg wrap"><div><p class="pill mono">${esc(s.pill)}</p>
<h1>${s.head.split('\n').filter(x=>x.trim()).slice(0,3).map(l=>`<span>${esc(l)}</span>`).join(' ')}</h1>
<p class="lead">${esc(s.sub)}</p>${btn('Get a free quote','#contact','inv')}</div>
<div class="glass"><div><span class="mono">Call or text</span><b>${lead.phone?`<a href="${esc(tel)}">${esc(lead.phone)}</a>`:'Use the form below'}</b></div><div><span class="mono">Where we work</span><b>${esc(area)}</b></div><div><span class="mono">${hours.length?'Hours':'What we do'}</span><b>${esc(hours[0]||t.label)}</b></div></div></div>
<div class="ticker"><ul>${tr}${tr}</ul><ul aria-hidden="true">${tr}${tr}</ul></div>
</section>
<section class="sec lightsec" id="about"><div class="wrap about">
<div class="aph rv"><img src="${img(P[1][0],1000,900)}" alt="${alt(1)}" loading="lazy"><div class="stats">${stat(s.years||R.rating,s.years?'Years working':'Google rating')}${stat(s.jobs||R.count,s.jobs?'Jobs finished':'Google reviews')}</div></div>
<div class="rv">${eye('About')}<h2>${t.about.map(esc).join('<br>')}</h2><p>${esc(t.aboutText)}</p>${btn('About us','#why','blk')}</div></div></section>
<section class="sec lightsec" id="services" style="background:var(--sec)"><div class="wrap"><div class="split rv"><div>${eye('Services')}<h2>What we do around ${esc(city)}</h2></div><p>Not sure which one you need? Describe the problem and we will point you to the right one, even if it is the small one.</p></div>
<div class="svcs">${services.map((v,i)=>`<article class="svc rv"><div class="ph"><img src="${img(P[2+shots[i]][0],700,800)}" alt="${alt(2+shots[i])}" loading="lazy"><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[shots[i]]}</svg></span></div><div class="tx"><h3>${esc(v[0])}</h3><p>${esc(v[1]||'')}</p><span class="mono">${esc(v[2]||t.label)}</span></div></article>`).join('')}</div></div></section>
<section class="sec lightsec" id="why"><div class="wrap"><div class="rv">${eye('Why us')}<h2 style="margin-bottom:44px">What you get on every job</h2></div>
<div class="bento rv"><div class="tile tall">${s.warranty?`<span class="mono">Workmanship warranty</span><span class="num">${esc(s.warranty)}</span><p>If our work fails, we come back and put it right.</p>`:hours.length?`<span class="mono">Hours</span><ul class="hrs">${hours.slice(0,7).map(h=>`<li>${esc(h)}</li>`).join('')}</ul>`:`<span class="mono">Call us</span><h3 style="margin-top:auto;font-size:28px">${esc(lead.phone||area)}</h3>`}</div>
<div class="tile chk"><h3 style="font-size:28px">Simple rules we stick to</h3><ul>${t.checks.map(c=>`<li>${check}${esc(c)}</li>`).join('')}</ul>${btn('Get a free quote','#contact','inv')}</div>
<div class="tile stripe">${s.happy?`<span class="mono">Would hire us again</span><span class="num">${esc(s.happy)}</span>`:`<span class="mono">${themes.length?'Reviewers mention':'What we do'}</span><h3 style="margin-top:auto;font-size:28px">${esc(themes[0]||t.label)}</h3>`}</div>
<div class="tile badge"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="${s.cred?'M24 3 42 10v13c0 11-8 18-18 22C14 41 6 34 6 23V10zM16 24l6 6 11-12':'M24 45S8 30 8 19a16 16 0 0 1 32 0c0 11-16 26-16 26zM24 13a6 6 0 1 0 0 12 6 6 0 0 0 0-12z'}" fill="none" stroke="currentColor" stroke-width="2.5"/></svg><h3>${esc(s.cred||'Working in '+area)}</h3></div></div></div></section>
${reviews.length||themes.length?`<section class="sec revs" id="reviews"><div class="wrap hd rv">${eye('Reviews')}<h2>${reviews.length?'What neighbors say':'What reviewers mention'}</h2></div><div class="tilt">${reviews.length?row(rowA,'a')+row(rowB,'b'):row(themes,'a',theme)+row([...themes].reverse(),'b',theme)}</div></section>`:''}
<section class="sec lightsec" id="blog"><div class="wrap"><div class="split rv"><div>${eye('Blog')}<h2>Worth knowing before you call</h2></div><p>Short answers to things people ask us most.</p></div>
<div class="posts">${post(t.posts[0],0,'lg')}${post(t.posts[1],1,'')}${post(t.posts[2],2,'')}</div></div></section>
<section class="sec lightsec" id="faq" style="padding-top:0"><div class="wrap">${eye('FAQ')}<h2>Questions, answered</h2><div class="faq">${faqs.map((f,i)=>`<details${i?'':' open'}><summary>${esc(f[0])}<i aria-hidden="true">+</i></summary><p>${esc(f[1])}</p></details>`).join('')}</div></div></section>
<section class="sec contact lightsec" id="contact"><div class="wrap cg"><div>${eye('Contact')}<h2>Tell us what is going on</h2><p>A couple of sentences is plenty. We will get back to you with questions or a price.</p>${lead.phone?`<a class="call" href="${esc(tel)}">${esc(lead.phone)}</a>`:''}</div>
<form name="quote" method="POST" ${live?'data-netlify="true" netlify-honeypot="company"':''} novalidate>${live?'<input type="hidden" name="form-name" value="quote">':''}<p class="hp" aria-hidden="true"><label>Leave empty <input name="company" tabindex="-1" autocomplete="off"></label></p>
<div class="f"><label for="n">Name</label><input id="n" name="name" autocomplete="name" required aria-describedby="n-e"><span class="err" id="n-e"></span></div>
<div class="f"><label for="p">Phone</label><input id="p" name="phone" type="tel" autocomplete="tel" required aria-describedby="p-e"><span class="err" id="p-e"></span></div>
<div class="f w"><label for="m">What do you need done?</label><textarea id="m" name="message" rows="5" required aria-describedby="m-e"></textarea><span class="err" id="m-e"></span></div>
<div class="f w"><button class="btn" type="submit" style="justify-self:start"><span>Send request</span><i aria-hidden="true">↗</i></button></div><p class="done" role="status"></p></form></div></section>
</main>
<footer><div class="wrap"><div class="big">${esc(word)}<sup>©</sup></div>
<div class="ft"><div><p>${esc(t.label)} for ${esc(city)} homes. Clear prices and clean work.</p><div class="socs">${socials}<a class="soc mono" href="${esc(maps)}" target="_blank" rel="noopener">Maps</a></div>${btn('Get in touch','#contact','inv')}</div>
<div class="cc"><div><span class="mono">Location</span>${esc(lead.address||lead.city||city)}</div>${lead.phone?`<a href="${esc(tel)}"><span class="mono">Phone</span>${esc(lead.phone)}</a>`:''}${lead.email?`<a href="mailto:${esc(lead.email)}"><span class="mono">Email</span>${esc(lead.email)}</a>`:''}</div>
<div class="fl"><a href="#top">Home</a><a href="#about">About</a><a href="#services">Services</a><a href="#why">Why us</a>${reviews.length||themes.length?'<a href="#reviews">Reviews</a>':''}<a href="#blog">Blog</a><a href="#faq">FAQ</a><a href="#contact">Contact</a></div></div>
<div class="copy mono"><span>© ${new Date().getFullYear()} ${esc(name)}</span><span>${esc(city)}</span></div></div></footer>
${t.posts.map((p,i)=>`<dialog id="post${i}" aria-labelledby="pt${i}"><h2 id="pt${i}">${esc(p[0])}</h2><p>${esc(p[1])}</p><p>${esc(p[2])}</p><button class="btn inv" type="button" data-close><span>Close</span><i aria-hidden="true">×</i></button></dialog>`).join('')}
<script>
(function(){
var d=document,q=function(s,r){return[].slice.call((r||d).querySelectorAll(s))},calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
var b=d.querySelector('.burger'),l=d.getElementById('links');
function menu(o){l.classList.toggle('open',o);b.setAttribute('aria-expanded',o)}
b.onclick=function(){menu(!l.classList.contains('open'))};
d.addEventListener('keydown',function(e){if(e.key==='Escape'&&l.classList.contains('open')){menu(false);b.focus()}});
q('a[href^="#"]').forEach(function(a){a.addEventListener('click',function(e){var t=d.getElementById(a.getAttribute('href').slice(1));if(!t)return;e.preventDefault();menu(false);t.scrollIntoView({behavior:calm?'auto':'smooth'})})});
function count(el){var v=el.dataset.count,m=v.match(/^(\\D*)(\\d+)(.*)$/);if(!m||calm)return;var s=performance.now();(function f(n){var k=Math.min(1,(n-s)/1200);k=1-Math.pow(1-k,3);el.textContent=m[1]+Math.round(m[2]*k)+m[3];if(k<1)requestAnimationFrame(f);else el.textContent=v})(s)}
if('IntersectionObserver'in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){io.unobserve(e.target);e.target.classList.add('in');q('[data-count]',e.target).forEach(count)}})},{threshold:.12});q('.rv').forEach(function(e){io.observe(e)})}else q('.rv').forEach(function(e){e.classList.add('in')});
q('[data-post]').forEach(function(x){x.onclick=function(){d.getElementById(x.dataset.post).showModal()}});
q('dialog').forEach(function(g){g.onclick=function(e){if(e.target===g||e.target.closest('[data-close]'))g.close()}});
var f=d.querySelector('form'),out=d.querySelector('.done'),LIVE=${live};
function bad(i){var v=i.value.trim(),m='';if(!v)m='Please fill this in.';else if(i.type==='tel'&&v.replace(/\\D/g,'').length<10)m='Enter a full phone number.';i.setAttribute('aria-invalid',!!m);d.getElementById(i.id+'-e').textContent=m;return!!m}
var fs=q('input[required],textarea[required]',f);fs.forEach(function(i){i.addEventListener('blur',function(){if(i.value)bad(i)})});
f.addEventListener('submit',function(e){e.preventDefault();out.textContent='';var x=fs.filter(bad);if(x.length){x[0].focus();return}
if(!LIVE){out.textContent='The form works. This is a preview, so nothing was sent.';return}
out.textContent='Sending...';fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(f)).toString()}).then(function(r){if(!r.ok)throw 0;f.reset();out.textContent='Got it. We will be in touch soon.'}).catch(function(){out.textContent='That did not go through. Please call us instead.'})});
})();
</script>
</body>
</html>`;
};
})();
