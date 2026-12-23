// The rules of New York AI Events that need no page: what an event is, which events match a
// choice of filters, and how an event is put in words for an assistant.
// The page (app.js), the assistant's actions (site-actions.js) and the read actions shared
// with other agent sites (bridge/bridge-actions.js) all use this file, so there is one set of
// rules. Nothing here touches the document, storage or the network, and nothing here knows
// anything about the visitor.
import {E,C,N,K,WAIT} from './events-data.js';

export const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
// the time in New York now, as "2026-12-23T14:05"; every time on this site is New York time
export const nyNow=()=>new Date().toLocaleString('sv-SE',{timeZone:'America/New_York'}).replace(' ','T').slice(0,16);
export const ymd=s=>s.slice(0,10),many=(n,w)=>`${n} ${w}${n==1?'':'s'}`;
export const fmt=(s,o)=>{const[y,m,d]=ymd(s).split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-US',o)};
export const md=s=>fmt(s,{month:'short',day:'numeric'});
export const clock=s=>{const h=+s.slice(11,13),m=s.slice(14,16);return{t:(h%12||12)+(m=='00'?'':':'+m),p:h<12?'AM':'PM'}};
export const span=(s,e)=>{const a=clock(s),b=clock(e);return a.t+(a.p==b.p?'':' '+a.p)+'–'+b.t+' '+b.p};
export const cost=p=>{const n=(p.match(/\d[\d,]*(\.\d+)?/g)||[]).map(x=>+x.replace(/,/g,''));return/^free$/i.test(p)?[0,0]:n.length?[/free/i.test(p)?0:Math.min(...n),Math.max(...n)]:null};
export const usd=n=>'$'+(Number.isInteger(n=Math.round(n*100)/100)?n.toLocaleString('en-US'):n.toFixed(2));
export const idOf=(u,s)=>{const p=u.replace(/^https?:\/\/(www\.)?/,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/-$/,'');return(p.split('-').length<3?ymd(s)+'-':'')+p.slice(-80)};
// a slot to present your own work: a demo, a pitch or a talk, and how to get it
export const SLOT={demo:'Demo slot',pitch:'Pitch slot',talk:'Speaker slot'},stage=v=>{const m=/^(Demo|Pitch|Talk): (.+)$/.exec(v||'');if(!m)return null;const t=m[1].toLowerCase();return{t,name:SLOT[t],how:m[2],say:`present presenter ${SLOT[t]} ${t} ${m[2]}`}};
export const make=([s,e,l,top,n,u,what,w,p,g,k='',z='',v=''])=>{const hk=z&&'hackathon '+z,pv=stage(v),sv=pv?pv.say:'';return{id:idOf(u,s),s,e,l,top,n,u,what,w,p,g,k,z,pv,c:cost(p),full:g==WAIT,fx:fold([n,w,p,g,hk,sv].join(' ')),x:fold([n,what,w,p,g,hk,sv].join(' '))}};
// hackathons: can you win money there, and how much. Without new prizes on its page, the text gives the last ones
export const cash=z=>/\$\d|cash/i.test(z)&&!/no cash/i.test(z),pot=z=>Math.max(0,...(z.match(/\$[\d,]+/g)||[]).map(x=>+x.replace(/\D/g,'')));
export const HK={all:()=>true,free:e=>e.c&&!e.c[1],cash:e=>cash(e.z),big:e=>cash(e.z)&&pot(e.z)>=1e5},HT={free:' with free entry',cash:' with cash prizes',big:' with $100K+ in prizes'};
export const SG={all:e=>!!e.pv,demo:e=>e.pv?.t=='demo',pitch:e=>e.pv?.t=='pitch',talk:e=>e.pv?.t=='talk'},SGT={all:' where you can present',demo:' with demo slots',pitch:' with pitch slots',talk:' with speaker slots'};
export const order=(a,b)=>a.s<b.s?-1:a.s>b.s?1:0,undated=e=>/no date/i.test(e.k);
export const conf=K.map(([s,e,l,n,u,what,w,p,g,note,lo,hi,k='',v=''])=>{const c=make([s,e,l,0,n,u,what,w,p,g,k,'',v]);return{...c,conf:1,note,lo,hi,c:hi?[lo,hi]:null,x:c.x+' conference '+fold(note)}}).sort(order);
export const ev=[...E.map(make),...conf.filter(c=>!undated(c))].sort(order);
export const by=Object.fromEntries([...ev,...conf].map(e=>[e.id,e]));
// An event from its ID. A model sometimes gives the event's link or its exact name instead, so
// those work too, but only when they point to one event. It never guesses between two.
const bare=u=>String(u).trim().replace(/^https?:\/\/(www\.)?/,'').replace(/[?#].*$/,'').replace(/\/+$/,'').toLowerCase();
export const eventFor=key=>{
const k=String(key??'').trim();
if(!k)return null;
if(Object.hasOwn(by,k))return by[k];
const all=Object.values(by),u=bare(k),link=all.filter(e=>bare(e.u)==u);
if(link.length==1)return link[0];
const n=fold(k),name=all.filter(e=>fold(e.n)==n);
return name.length==1?name[0]:null;
};

// The public filters. The page's chips and the assistant both test an event with this.
// f is {line:'all'|'a'|'b'|'ab', hack:''|'all'|'free'|'cash'|'big', pres:''|'all'|'demo'|'pitch'|'talk', nopaid, online, picks, nofull}
export const matches=(e,f,words=[])=>(f.line=='all'||e.l.includes(f.line))&&(!f.hack||e.z&&HK[f.hack](e))&&(!f.pres||SG[f.pres](e))&&!(f.nopaid&&e.c&&e.c[0]>0)&&(!f.online||/online/i.test(e.w))&&(!f.picks||e.top)&&!(f.nofull&&e.full)&&words.every(w=>e.x.includes(w));
// every community with the events it has from now on
export const hosts=now=>C.map(([g,n,l,m,t],i)=>({g,n,l,t,i,e:ev.filter(e=>e.e>=now&&m.some(k=>e.u.includes(k)))}));

// ---- the same things in plain words, for an assistant ----
// The words an assistant uses for the filters. The page's chips have the same choices.
const KINDS={any:'all',see_projects:'a',meet_founders:'b',both:'ab'};
const HACKS={no_filter:'',all_hackathons:'all',free_entry:'free',cash_prizes:'cash',prizes_100k_plus:'big'};
const SLOTS={no_filter:'',any_slot:'all',demo:'demo',pitch:'pitch',talk:'talk'};
// The spans a visitor names. The page works them out, because a model has no clock. A week runs Monday to Sunday.
const PERIODS=['any_time','today','tomorrow','this_week','this_weekend','next_week','this_month','next_month'];
export const WORDS={kind:Object.keys(KINDS),hackathons:Object.keys(HACKS),present_slot:Object.keys(SLOTS),conferences:['with_events','only','hide'],period:PERIODS};
export const toFilter=a=>({line:KINDS[a.kind]||'all',hack:HACKS[a.hackathons]||'',pres:SLOTS[a.present_slot]||'',nopaid:!!a.free_only,online:!!a.online_only,picks:!!a.top_picks_only,nofull:!!a.hide_full});
// the same filters back in the words the tools take, for what the page reports
const back=o=>Object.fromEntries(Object.entries(o).map(([word,code])=>[code,word]));
const KINDS_BACK=back(KINDS),HACKS_BACK=back(HACKS),SLOTS_BACK=back(SLOTS);
export const fromFilter=f=>({kind:KINDS_BACK[f.line]||'any',hackathons:HACKS_BACK[f.hack||''],present_slot:SLOTS_BACK[f.pres||''],free_only:!!f.nopaid,online_only:!!f.online,top_picks_only:!!f.picks,hide_full:!!f.nofull});
// the words of a search, without the commas, quotes and colons around them
export const wordsOf=text=>fold(String(text||'')).split(/\s+/).map(w=>w.replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}+#%]+$/gu,'')).filter(Boolean);
export const isDay=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v));
const utc=d=>{const[y,m,n]=d.split('-').map(Number);return new Date(Date.UTC(y,m-1,n))};
export const addDays=(d,n)=>{const x=utc(d);x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const lastOf=(y,m)=>new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
// first and last day of a named span, counted from the day t ('2026-12-23'); null for no span
export const periodSpan=(p,t)=>{
const w=utc(t).getUTCDay(),sun=(7-w)%7,[y,m]=t.split('-').map(Number),ny=m==12?y+1:y,nm=m==12?1:m+1;
return p=='today'?[t,t]:p=='tomorrow'?[addDays(t,1),addDays(t,1)]:p=='this_week'?[t,addDays(t,sun)]:p=='this_weekend'?[w?addDays(t,6-w):t,addDays(t,sun)]:p=='next_week'?[addDays(t,sun+1),addDays(t,sun+7)]:p=='this_month'?[t,lastOf(y,m)]:p=='next_month'?[ny+'-'+String(nm).padStart(2,'0')+'-01',lastOf(ny,nm)]:null;
};

// A model has no clock, so every answer carries today's date, and every date has its weekday and year.
export const dayWords=s=>fmt(s,{weekday:'short',month:'short',day:'numeric',year:'numeric'});
export const today=now=>({date:ymd(now),weekday:dayWords(now),time:clock(now).t+' '+clock(now).p,time_zone:'New York time'});
export const openNow=(e,now)=>e.s<ymd(now)&&e.e>=now;
export const whenWords=(e,now)=>{
if(undated(e))return'2027, no date yet';
const k=e.k.replace(/^(All|Two|Three|Four|Five|Until)/,s=>s.toLowerCase());
return k&&openNow(e,now)?'Open now, '+k:`${dayWords(e.s)}, ${k||span(e.s,e.e)}`;
};
const cut=(s,n)=>s.length>n?s.slice(0,n).replace(/\s+\S*$/,'')+'…':s;
export const kindWords=l=>l=='ab'?'See projects and meet founders':l=='a'?'See projects':'Meet founders';
// one event as the page's card shows it: only public facts
export const brief=(e,now)=>({
event_id:e.id,name:e.n,when:whenWords(e,now),
...(!undated(e)&&{date:ymd(e.s)}),...(!undated(e)&&ymd(e.e)!=ymd(e.s)&&{end_date:ymd(e.e)}),
kind:kindWords(e.l),where:e.w,price:e.p,getting_in:e.g,about:cut(e.what,170),
...(e.z&&{hackathon_prizes:e.z}),...(e.pv&&{present_your_work:`${e.pv.name}: ${e.pv.how}`}),
...(e.top&&{top_pick:true}),...(e.full&&{full:true}),...(e.conf&&{conference:true}),
link:e.u,
});
export const detail=(e,now)=>({
...brief(e,now),about:e.what,
...(!undated(e)&&{starts:e.s.replace('T',' '),ends:e.e.replace('T',' ')}),
...(e.conf&&e.note&&{know_before_you_pay:e.note}),
over:e.e<now,
});

// Find events from now on. a holds the assistant's words for the filters (see WORDS), text,
// period, from_date, to_date, limit and page. A given date wins over the period. It never
// returns events that are over.
export const search=(a,now)=>{
const t=ymd(now),sp=periodSpan(a.period,t),d0=a.from_date||sp?.[0],from=d0&&d0>t?d0:t,to=a.to_date||sp?.[1]||'';
if(a.from_date&&!isDay(a.from_date))return{ok:false,reason:'from_date is not a date like 2027-01-31.',field:'from_date'};
if(to&&!isDay(to))return{ok:false,reason:'to_date is not a date like 2027-01-31.',field:'to_date'};
if(to&&to<from)return{ok:false,reason:to<t?'to_date is before today. This site lists only events from today on.':'to_date is before from_date.',field:'to_date',today:today(now)};
const f=toFilter(a),words=wordsOf(a.text),only=a.conferences=='only';
const live=(only?conf:a.conferences=='hide'?ev.filter(e=>!e.conf):ev).filter(e=>e.e>=now&&matches(e,f,words));
const dated=live.filter(e=>!undated(e)),starts=dated.filter(e=>ymd(e.s)>=from&&(!to||ymd(e.s)<=to));
const going=dated.filter(e=>ymd(e.s)<from&&ymd(e.e)>=from).sort((x,y)=>x.e<y.e?-1:1);
const none=only&&!a.from_date&&!to?live.filter(undated):[];
const size=Math.min(25,Math.max(1,a.limit||10)),page=Math.max(1,a.page||1),skip=(page-1)*size;
return{
today:today(now),from_date:from,...(to&&{to_date:to,dates:from==to?dayWords(from):dayWords(from)+' to '+dayWords(to)}),
total:starts.length,page,events:starts.slice(skip,skip+size).map(e=>brief(e,now)),more:Math.max(0,starts.length-skip-size),
already_open_total:going.length,already_open:page==1?going.slice(0,5).map(e=>brief(e,now)):[],
...(none.length&&{no_date_yet:none.map(e=>brief(e,now))}),
// nothing starts in the span: the next ones after it, so the answer can still help
...(to&&!starts.length&&{next_after:dated.filter(e=>ymd(e.s)>to).slice(0,3).map(e=>brief(e,now))}),
};
};
// who runs the events, and where new ones appear
export const communities=(now,text)=>{
const words=wordsOf(text),hit=s=>words.every(w=>fold(s).includes(w)),R=hosts(now);
return{
today:today(now),
with_events_now:R.filter(c=>c.e.length&&hit(c.n+' '+(c.t||''))).map(c=>({name:c.n,group:c.g?'New York group':'AI company',...(c.t&&{about:c.t}),link:c.l[0][1],upcoming_events:c.e.length,next_event:{event_id:c.e[0].id,name:c.e[0].n,date:ymd(c.e[0].s<now?now:c.e[0].s)}})),
no_new_york_event_now:[...R.filter(c=>!c.e.length).map(c=>[c.n,c.l[0][1]]),...N].filter(([n,,t])=>hit(n+' '+(t||''))).map(([name,link,note])=>({name,link,...(note&&{note})})),
};
};
