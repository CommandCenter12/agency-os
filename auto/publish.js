#!/usr/bin/env node
/* The only way an automatic run may publish a preview. It refuses anything unproven, repeated or over the limit.
   node auto/publish.js seen   <previews> "<name>" "<town>" "<phone>"
   node auto/publish.js skip   <previews> "<name>" "<town>" "<phone>"
   node auto/publish.js photos <trade>
   node auto/publish.js add    <previews> <file.json>      file: [{name,trade,city,address,phone,hoods,listing,websiteCheck,services,serviceSources,themes,hours,rating,count,photos}] */
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
const g={URL,URLSearchParams,console};g.window=g;vm.createContext(g);
for(const f of['data.js','template.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js',f),'utf8'),g);
const MAX=3,BASE='https://commandcenter12.github.io/site-previews/';
const [,,cmd,dir,...a]=process.argv,die=m=>{console.error('REFUSED: '+m);process.exit(1)};
const slug=s=>String(s).toLowerCase().replace(/&/g,'and').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const digits=p=>String(p||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
/* businesses we passed on are kept as fingerprints, so the public list never names them */
const mark=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,16);
const marks=(n,c,p)=>[mark(slug(n)+'|'+slug(String(c).split(',')[0])),...(digits(p).length===10?[mark(digits(p))]:[])];
const read=(f,d)=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):d;
if(cmd==='photos'){const t=g.TRADES[dir];if(!t)die('trade must be one of '+Object.keys(g.TRADES).join(', '));t.photos.forEach((p,i)=>console.log(i,p[1]));process.exit()}
if(!dir||!fs.existsSync(path.join(dir,'.git')))die('give the site-previews checkout');
const feedFile=path.join(dir,'leads.json'),skipFile=path.join(dir,'checked.json');
const feed=read(feedFile,{add:true,leads:[]}),skipped=read(skipFile,[]);
const known=()=>new Set([...skipped,...feed.leads.flatMap(l=>marks(l.name,l.city,l.phone))]);
const write=()=>{fs.writeFileSync(feedFile,JSON.stringify(feed,null,1)+'\n');fs.writeFileSync(skipFile,JSON.stringify([...new Set(skipped)].sort(),null,1)+'\n')};
if(cmd==='seen'){const k=known();console.log(marks(...a).some(m=>k.has(m))?'already checked':'new')}
else if(cmd==='skip'){if(!a[0]||!a[1])die('name and town needed');skipped.push(...marks(...a));write();console.log('skipped')}
else if(cmd==='add'){
  const list=JSON.parse(fs.readFileSync(a[0],'utf8'));
  if(!Array.isArray(list)||!list.length||list.length>MAX)die(`1 to ${MAX} businesses at a time`);
  const today=new Date().toISOString().slice(0,10);
  if(feed.leads.filter(l=>l.added===today).length+list.length>MAX)die(`no more than ${MAX} a day`);
  const str=(v,max)=>{if(typeof v!=='string')die('every field must be text');if(v.length>max||/[<>{}]|https?:|www\./i.test(v))die('bad text: '+v.slice(0,60));return v.trim()};
  const claim=/licen[sc]ed|insured|bonded|certified|guarante|warrant|\bfree\b|\bbest\b|#\s?1|number one|24\s?\/\s?7|24 hours|years|since \d|top.rated|award|emergency|lorem|example|placeholder|[$%]/i;
  const http=u=>typeof u==='string'&&/^https:\/\/[^\s<>"]+$/.test(u),pages=[];
  for(const r of list){
    const name=str(r.name,60),city=str(r.city,60),address=str(r.address||'',120),phone=digits(r.phone);
    if(!name)die('name missing');if(!g.TRADES[r.trade])die(name+': unknown trade');
    if(!/^[A-Za-z .'-]+, TX$/.test(city))die(name+': city must look like "Seguin, TX"');
    if(!/^[2-9]\d{2}[2-9]\d{6}$/.test(phone)||/^\d{3}555/.test(phone))die(name+': needs a real 10 digit phone');
    if(!http(r.listing)||!/^https:\/\/(www\.)?(google\.com\/maps|maps\.google\.com|maps\.app\.goo\.gl)/.test(r.listing))die(name+': needs its Google Maps listing link');
    if(r.websiteCheck!=='none')die(name+': websiteCheck must be "none", after looking for a website');
    const services=g.lines(str(r.services,400)),src=r.serviceSources;
    if(services.length<2||services.length>8)die(name+': needs 2 to 8 proven services');
    if(!Array.isArray(src)||!src.length||!src.every(http))die(name+': needs links that prove the services');
    const themes=g.lines(str(r.themes||'',200)).slice(0,3),hours=g.lines(str(r.hours||'',200)).slice(0,7);
    for(const x of[...services,...themes])if(claim.test(x)||x.length>70)die(`${name}: this claim is not allowed: ${x}`);
    if(/24 hours/i.test(hours.join(' ')))die(name+': leave hours blank when Google says open 24 hours');
    const rate=+r.rating||0,count=+r.count||0;if(rate<0||rate>5)die(name+': bad rating');
    const show=rate>=4.3&&count>=5&&Number.isInteger(count);
    const pics=g.TRADES[r.trade].photos,ph=String(r.photos||'').split(',').map(Number);
    if(ph.length<3||new Set(ph).size!==ph.length||!ph.every(i=>Number.isInteger(i)&&pics[i]))die(name+': pick 3 or more photo numbers that fit the services');
    const k=known();if(marks(name,city,phone).some(m=>k.has(m)))die(name+': already checked before');
    let s=slug(name);if(!s)die('name has no letters');if(fs.existsSync(path.join(dir,s)))s+='-'+slug(city.split(',')[0]);if(fs.existsSync(path.join(dir,s))||pages.some(p=>p[0]===s))die(name+': page already exists');
    const lead={v:2,id:s.replace(/-/g,''),name,trade:r.trade,city,hoods:str(r.hoods||'',120)||city.split(',')[0],address,phone:`(${phone.slice(0,3)}) ${phone.slice(3,6)}-${phone.slice(6)}`,email:'',stage:1,source:'auto',fee:200,retainer:50,payments:[],previewUrl:BASE+s+'/',notes:'',added:today,pick:'',layout:'',built:1+Math.max(0,...feed.leads.map(l=>l.built)),site:{photos:ph.join(',')},
      research:{site:'none',google:true,listing:true,services:services.join('\n'),themes:themes.join('\n'),noReviews:!themes.length,hours:hours.join('\n'),rating:show?rate.toFixed(1):'',count:show?String(count):'',honest:true,doneAt:today}};
    feed.leads.push(lead);lead.layout=g.autoLayout(lead,feed.leads);
    const html=g.generateSite(lead);if(!/noindex/.test(html)||!/Sample design for/.test(html)||/undefined|NaN|\[object/.test(html))die(name+': page did not build cleanly');
    pages.push([s,html,g.LAYOUTS[lead.layout]]);
  }
  for(const[s,h]of pages){fs.mkdirSync(path.join(dir,s));fs.writeFileSync(path.join(dir,s,'index.html'),h)}
  write();pages.forEach(p=>console.log(`${BASE}${p[0]}/  ${p[2]}`));
}else die('use seen, skip, photos or add');
