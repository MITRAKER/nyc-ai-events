// New York AI Events: the page. Everything a visitor can do here is in this file.
// The event lists are in events-data.js, and the rules that need no page are in events-core.js.
// At the end, App.page gives the assistant the same operations that the page's own buttons use.
import {C,N,UPDATED} from './events-data.js';
import {fold,nyNow,ymd,many,fmt,md,clock,span,cost,usd,cash,pot,HK,HT,SG,SGT,order,undated,conf,ev,by,matches,hosts,toFilter,fromFilter,wordsOf,eventFor,isDay as realDay,today,brief,detail,search,communities} from './events-core.js';

// The one page object. site-actions.js and site.js import it from this same file.
export class App{static page=null;static map=null}

function start(){
const $=id=>document.getElementById(id),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let now=nyNow();
const day=s=>(ymd(s)==ymd(now)?'Today, ':fmt(s,{weekday:'short'})+', ')+md(s);
const at=e=>e.s<ymd(now)&&e.e>=now?'0':ymd(e.s);
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const and=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1);

// short messages
let tt;
const toast=(m,label,fn)=>{const t=$('toast');t.textContent='';t.append(Object.assign(document.createElement('span'),{textContent:m}));if(label)t.append(Object.assign(document.createElement('button'),{textContent:label,onclick(){t.classList.remove('on');fn()}}));t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),7000)};
const copy=async(text,msg)=>{try{await navigator.clipboard.writeText(text);toast(msg)}catch(_){$('dtext').value=text;$('dlg').showModal();$('dtext').select()}};
$('dclose').onclick=()=>$('dlg').close();

// reading calendars: .ics text, Google's .zip, and Google Calendar through Claude, all turned into busy times in New York time
const NY='America/New_York',DAY=864e5,zf={};
const wall=(t,z)=>(zf[z]??=new Intl.DateTimeFormat('sv-SE',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})).format(t).replace(' ','T');
const inst=(w,z)=>{const t=Date.parse(w+':00Z');let g=t;for(let i=0;i<2;i++)g+=t-Date.parse(wall(g,z)+':00Z');return g};
const dn=s=>Date.parse(s.slice(0,10))/DAY,ds=n=>new Date(n*DAY).toISOString().slice(0,10),dow=n=>((n+4)%7+7)%7;
const WD=['SU','MO','TU','WE','TH','FR','SA'];
const ZW={'eastern standard time':NY,'central standard time':'America/Chicago','mountain standard time':'America/Denver','pacific standard time':'America/Los_Angeles','gmt standard time':'Europe/London','w. europe standard time':'Europe/Berlin','romance standard time':'Europe/Paris','india standard time':'Asia/Kolkata','tzone://microsoft/utc':'UTC'};
const zone=z=>{z=String(z||NY).replace(/"/g,'');z=ZW[z.toLowerCase()]||(z.match(/(Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific|US|Etc)\/[\w\/+-]+$/)||[z])[0];try{wall(0,z);return z}catch(_){return NY}};
const stamp=(v,par='')=>{const m=/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d{0,2}(Z)?)?/.exec(v);if(!m)return;const d=`${m[1]}-${m[2]}-${m[3]}`;return m[4]?{w:`${d}T${m[4]}:${m[5]}`,z:m[6]?'UTC':zone((/TZID=("[^"]*"|[^;]*)/i.exec(par)||[])[1])}:{w:d+'T00:00',a:1,z:NY}};
const nyOf=x=>x.a||x.z==NY?x.w:wall(inst(x.w,x.z),NY);
// the start times a repeat rule gives from day lo up to day hi
const repeat=(s,rule,z,lo,hi)=>{
const R={};rule.toUpperCase().split(';').forEach(p=>{const[k,v]=p.split('=');R[k]=v});
const n=Math.max(1,+R.INTERVAL||1),max=+R.COUNT||1/0,t=s.slice(10),d0=dn(s),ws=Math.max(0,WD.indexOf(R.WKST||'MO')),[y0,m0,md]=s.slice(0,10).split('-').map(Number);
const nums=k=>R[k]?R[k].split(',').map(Number):null,bm=nums('BYMONTH'),bmd=nums('BYMONTHDAY'),pos=nums('BYSETPOS');
const bd=R.BYDAY?R.BYDAY.split(',').map(x=>[parseInt(x)||0,WD.indexOf(x.slice(-2))]).filter(x=>x[1]>=0):null;
let till='9999';if(R.UNTIL){const u=stamp(R.UNTIL);if(u)till=u.a?u.w.slice(0,10)+'T99':u.z=='UTC'?wall(inst(u.w,'UTC'),z):u.w}
const mon=x=>+ds(x).slice(5,7),size=(y,m)=>new Date(Date.UTC(y,m+1,0)).getUTCDate();
const month=(y,m)=>{const a=Date.UTC(y,m,1)/DAY,len=size(y,m);
if(bmd)return bmd.map(d=>d<0?len+1+d:d).filter(d=>d>0&&d<=len).map(d=>a+d-1).filter(x=>!bd||bd.some(b=>b[1]==dow(x)));
if(bd)return bd.flatMap(([k,w])=>{const l=[];for(let x=a+(w-dow(a)+7)%7;x<a+len;x+=7)l.push(x);return k?[l.at(k>0?k-1:k)].filter(x=>x!=null&&Math.abs(k)<=l.length):l});
return md<=len?[a+md-1]:[]};
const per={DAILY:1,WEEKLY:7,MONTHLY:31,YEARLY:366}[R.FREQ],out=[];
if(!per)return[s];
let seen=0,p=max==1/0?Math.max(0,Math.floor((dn(lo)-d0)/per/n)-1):0;
for(let g=0;g<2e4;g++,p++){
let c,head;
if(R.FREQ=='DAILY'){head=d0+p*n;const l=size(+ds(head).slice(0,4),mon(head)-1),d=+ds(head).slice(8);c=(!bm||bm.includes(mon(head)))&&(!bd||bd.some(b=>b[1]==dow(head)))&&(!bmd||bmd.some(x=>x==d||x<0&&l+1+x==d))?[head]:[]}
else if(R.FREQ=='WEEKLY'){head=d0-(dow(d0)-ws+7)%7+p*7*n;c=(bd||[[0,dow(d0)]]).map(b=>head+(b[1]-ws+7)%7).filter(x=>!bm||bm.includes(mon(x)))}
else if(R.FREQ=='MONTHLY'){const m=m0-1+p*n,y=y0+Math.floor(m/12);head=Date.UTC(y,m%12,1)/DAY;c=!bm||bm.includes(m%12+1)?month(y,m%12):[]}
else{head=Date.UTC(y0+p*n,0,1)/DAY;c=(bm||[m0]).flatMap(m=>month(y0+p*n,m-1))}
if(ds(head)>hi)break;
c=[...new Set(c)].sort((a,b)=>a-b);
if(pos)c=[...new Set(pos.map(k=>k>0?c[k-1]:c[c.length+k]))].filter(x=>x!=null).sort((a,b)=>a-b);
for(const x of c){if(x<d0)continue;const w=ds(x)+t;if(w>till||++seen>max)return out;if(w>=lo&&w<hi)out.push(w)}
}
return out};
// one line of a calendar file
const PR=/^(BEGIN|END|X-WR-CALNAME|UID|SUMMARY|DESCRIPTION|LOCATION|URL|DTSTART|DTEND|DURATION|RRULE|EXDATE|RDATE|RECURRENCE-ID|STATUS|TRANSP|X-MICROSOFT-CDO-BUSYSTATUS|ATTENDEE)((?:;[\w-]+=(?:"[^"]*"|[^":;,]*)(?:,(?:"[^"]*"|[^":;,]*))*)*):(.*)$/i;
const plain=v=>v.replace(/\\n/gi,' ').replace(/\\([,;\\])/g,'$1').trim();
const prop=(o,k,par,v,me)=>{
const many=to=>v.split(',').forEach(x=>{const s=stamp(x,par);if(s)to.push(s)});
if(k=='UID')o.uid=v;
else if(k=='SUMMARY')o.t=plain(v).slice(0,120);
else if(k=='DESCRIPTION'||k=='LOCATION'||k=='URL')o.x=(o.x||'')+' '+v;
else if(k=='DTSTART')o.s=stamp(v,par);
else if(k=='DTEND')o.e=stamp(v,par);
else if(k=='DURATION'){const m=/P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(v)||[];o.len=((+m[1]||0)*7+(+m[2]||0))*DAY+((+m[3]||0)*60+(+m[4]||0))*6e4}
else if(k=='RRULE')o.r=v;
else if(k=='EXDATE')many(o.ex);
else if(k=='RDATE')many(o.rd);
else if(k=='RECURRENCE-ID')o.id=stamp(v,par);
else if(k=='STATUS'?/cancelled/i.test(v):k=='TRANSP'?/transparent/i.test(v):k=='ATTENDEE'?/PARTSTAT="?DECLINED/i.test(par)&&me.includes(v.replace(/^mailto:/i,'').toLowerCase()):k[0]=='X'&&/free/i.test(v))o.no=1;
};
const readIcs=(src,file='')=>{
const out=[],me=[file.replace(/^.*\//,'').replace(/(\.ical|\.ics)+$/i,'').toLowerCase()];let o=null,deep=0,name='';
for(const l of src.replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'').split('\n')){
const m=PR.exec(l);if(!m)continue;
const k=m[1].toUpperCase(),v=m[3];
if(k=='BEGIN'){if(o)deep++;else if(/^vevent/i.test(v)){o={t:'',ex:[],rd:[]};deep=0}}
else if(k=='END'){if(deep)deep--;else if(o){out.push(o);o=null}}
else if(k=='X-WR-CALNAME'){name=plain(v);me.push(name.toLowerCase())}
else if(o&&!deep)prop(o,k,m[2],v,me);
}
return{name:name||me[0],events:out,ok:/BEGIN:VCALENDAR/i.test(src)}};
// every busy time from day lo up to day hi, repeats written out
const spread=(evs,lo,hi)=>{
const out=[],moved={};
for(const o of evs)if(o.id&&o.uid)(moved[o.uid]??=new Set).add(nyOf(o.id));
for(const o of evs){
if(!o.s||o.no)continue;
const all=o.s.a,z=o.s.z;
let len=o.e?all?(dn(o.e.w)-dn(o.s.w))*DAY:inst(o.e.w,o.e.z)-inst(o.s.w,z):o.len||0;
if(all)len=Math.max(DAY,len);
const starts=o.r&&!o.id?repeat(o.s.w,o.r,z,ds(dn(lo)-Math.ceil(len/DAY)-1),hi):[o.s.w];
for(const x of o.id?[]:o.rd)starts.push(x.a||x.z==z?x.w:wall(inst(x.w,x.z),z));
const cut=new Set(o.ex.map(nyOf));
for(const w of new Set(starts)){
const s=all?w:nyOf({w,z});
if(cut.has(s)||o.ex.some(x=>x.a&&x.w.slice(0,10)==w.slice(0,10))||!o.id&&moved[o.uid]?.has(s))continue;
const e=all?ds(dn(w)+Math.round(len/DAY))+'T00:00':wall(inst(w,z)+len,NY);
if(e>lo&&s<hi&&e>s)out.push({s,e,t:o.t,x:o.x||'',...(all&&{a:1}),...(o.g&&{g:o.g})});
}}
return out};
const unzip=async(b,want=/\.ics$/i)=>{
const v=new DataView(b.buffer,b.byteOffset,b.byteLength),td=new TextDecoder(),u2=i=>v.getUint16(i,true),u4=i=>v.getUint32(i,true),out=[];
let i=b.length-22;while(i>=0&&u4(i)!=0x06054b50)i--;
for(let n=u2(i+10),p=u4(i+16);n--;p+=46+u2(p+28)+u2(p+30)+u2(p+32)){
const name=td.decode(b.subarray(p+46,p+46+u2(p+28))),at=u4(p+42);
if(!want.test(name))continue;
const s=at+30+u2(at+26)+u2(at+28),raw=b.subarray(s,s+u4(p+20));
out.push([name,u2(p+10)?await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text():td.decode(raw)]);
}
return out};
const gtime=x=>{if(x?.date)return{w:x.date.slice(0,10)+'T00:00',a:1,z:NY};if(!x?.dateTime)return;const z=zone(x.timeZone);return{w:/(Z|[+-]\d\d:?\d\d)$/.test(x.dateTime)?wall(Date.parse(x.dateTime),z):x.dateTime.slice(0,16),z}};
const fromGoogle=o=>{
const r={uid:o.recurringEventId||o.id,t:String(o.summary||'').slice(0,120),x:[o.description,o.location].join(' '),s:gtime(o.start),e:gtime(o.end),ex:[],rd:[],g:{i:o.id,l:o.htmlLink,one:!o.recurringEventId&&!(o.recurrence||[]).length&&!(o.attendees||[]).some(a=>!a.self)}};
if(o.recurringEventId)r.id=gtime(o.originalStartTime)||r.s;
for(const l of o.recurrence||[]){const m=PR.exec(l);if(m)prop(r,m[1].toUpperCase(),m[2],m[3],[])}
if(o.status=='cancelled'||/free/i.test(o.availability||'')||o.transparency=='transparent'||(o.attendees||[]).some(a=>a.self&&a.responseStatus=='declined'))r.no=1;
return r};
// end of reading calendars
// reading a resume: the text of a PDF, Word, OpenDocument, RTF or plain file, all inside this browser
const bstr=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return s};
const glue=l=>{const o=new Uint8Array(l.reduce((n,c)=>n+c.length,0));let p=0;for(const c of l){o.set(c,p);p+=c.length}return o};
const inflate=async b=>{
const run=async(d,step)=>{const z=new DecompressionStream('deflate'),w=z.writable.getWriter(),r=z.readable.getReader(),out=[];let bad=false;
(async()=>{for(let i=0;i<d.length;i+=step)await w.write(d.subarray(i,i+step));await w.close()})().catch(()=>{});
try{for(;;){const{done,value}=await r.read();if(done)break;out.push(value)}}catch(_){bad=true}
return[glue(out),bad]};
for(let cut=0;cut<3;cut++){const[o,bad]=await run(b.subarray(0,b.length-cut),b.length);if(!bad)return o}
return(await run(b,512))[0]};
// the small language PDF files are written in: names are '/Name', strings {b}, links to other objects {r}, commands {op}
const END={},SHUT={},SHUTA={};
const lexer=(s,i=0)=>{
const TOK=/[^\0\t\n\f\r ()<>\[\]{}\/%]+/y,REF=/[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![A-Za-z])/y;
const skip=()=>{for(;;i++){const c=s.charCodeAt(i);if(c==37){while(i<s.length&&s[i]!='\n'&&s[i]!='\r')i++}else if(!(c==32||c==10||c==13||c==9||c==12||c===0))return}};
const next=()=>{
skip();if(i>=s.length)return END;
const c=s[i];
if(c=='('){let d=1,o='';for(i++;i<s.length;i++){let h=s[i];
if(h=='\\'){h=s[++i];const m=/^[0-7]{1,3}/.exec(s.substr(i,3));if(m){o+=String.fromCharCode(parseInt(m[0],8)&255);i+=m[0].length-1}else if(h=='\r'){if(s[i+1]=='\n')i++}else if(h!='\n')o+={n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'}[h]??h;continue}
if(h=='(')d++;if(h==')'&&!--d){i++;break}o+=h}return{b:o}}
if(c=='<'){
if(s[i+1]=='<'){i+=2;const d={};for(;;){const k=next();if(k===SHUT||k===END)break;const v=next();if(v===SHUT||v===END)break;if(typeof k=='string')d[k.slice(1)]=v}return d}
let j=s.indexOf('>',i);if(j<0)j=s.length;let h=s.slice(i+1,j).replace(/[^0-9a-f]/gi,''),o='';if(h.length%2)h+='0';i=j+1;for(let k=0;k<h.length;k+=2)o+=String.fromCharCode(parseInt(h.substr(k,2),16));return{b:o}}
if(c=='>'){i+=s[i+1]=='>'?2:1;return SHUT}
if(c=='['){i++;const a=[];for(;;){const v=next();if(v===SHUTA||v===END)break;if(v!==SHUT)a.push(v)}return a}
if(c==']'){i++;return SHUTA}
TOK.lastIndex=c=='/'?i+1:i;const t=TOK.exec(s)?.[0]||'';
if(c=='/'){i+=1+t.length;return'/'+t.replace(/#([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)))}
if(!t){i++;return next()}
i+=t.length;
if(/^[+-]*(\d|\.\d)/.test(t)){if(/^\d+$/.test(t)){REF.lastIndex=i;const m=REF.exec(s);if(m){i+=m[0].length;return{r:+t}}}return parseFloat(t.replace(/^[+-]*-/,'-'))||0}
return t=='true'?true:t=='false'?false:t=='null'?null:{op:t}};
return{next,skip,get i(){return i},set i(v){i=v}}};
const GLYPH={space:' ',nbspace:' ',exclam:'!',quotedbl:'"',numbersign:'#',dollar:'$',percent:'%',ampersand:'&',quotesingle:"'",parenleft:'(',parenright:')',asterisk:'*',plus:'+',comma:',',hyphen:'-',minus:'-',period:'.',slash:'/',zero:'0',one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',colon:':',semicolon:';',equal:'=',question:'?',at:'@',underscore:'_',bar:'|',endash:'–',emdash:'—',bullet:'•',periodcentered:'·',quoteright:'’',quoteleft:'‘',quotedblleft:'“',quotedblright:'”',ff:'ff',fi:'fi',fl:'fl',ffi:'ffi',ffl:'ffl',dotlessi:'i',germandbls:'ß',ae:'æ',oslash:'ø'};
const MARK={acute:'\u0301',grave:'\u0300',circumflex:'\u0302',dieresis:'\u0308',tilde:'\u0303',cedilla:'\u0327',caron:'\u030c',ring:'\u030a'};
const glyph=n=>{n=n.replace(/\..*$/,'');if(GLYPH[n])return GLYPH[n];if(n.length==1)return n;let m=/^uni([0-9A-F]{4})/i.exec(n)||/^u([0-9A-F]{4,6})$/i.exec(n);if(m)return String.fromCodePoint(parseInt(m[1],16));m=/^([A-Za-z])([a-z]+)$/.exec(n);return m&&MARK[m[2]]?(m[1]+MARK[m[2]]).normalize('NFC'):''};
const table=n=>[...Array(256).keys()].map(c=>new TextDecoder(n).decode(new Uint8Array([c])));
const LIG={11:'ff',12:'fi',13:'fl',14:'ffi',15:'ffl',27:'ff',28:'fi',29:'fl',30:'ffi',31:'ffl'};
const pdfText=async b=>{
const s=bstr(b),pos={},pack={},memo={};
if(!s.slice(0,2048).includes('%PDF'))throw Error('bad');
if(/\/Encrypt[\s\0]*(\d+[\s\0]+\d+[\s\0]+R|<<)/.test(s))throw Error('locked');
for(const m of s.matchAll(/(?<!\d)(\d+)[\s\0]+\d+[\s\0]+obj(?![a-z])/g))pos[m[1]]=m.index+m[0].length;
const get=v=>{for(let n=0;v&&v.r!=null&&n<20;n++){const k=v.r;if(memo[k]===undefined){memo[k]=null;const p=pack[k];
if(p&&!(pos[k]>p[2]))memo[k]=lexer(p[0],p[1]).next();
else if(pos[k]!=null){const l=lexer(s,pos[k]),o=l.next();l.skip();if(o&&typeof o=='object'&&s.startsWith('stream',l.i)){let p=l.i+6;if(s[p]=='\r')p++;if(s[p]=='\n')p++;Object.defineProperty(o,'$at',{value:p})}memo[k]=o}}v=memo[k]}return v??null};
const list=v=>{v=get(v);return v==null?[]:Array.isArray(v)?v.map(get):[v]};
const keep=new Map;
const data=async o=>{
if(o?.$at==null)return'';
if(keep.has(o))return keep.get(o);
const p=o.$at,len=get(o.Length);let z=p+len;
if(!(len>=0)||!/^[\s\0]*endstream/.test(s.substr(z,16))){z=s.indexOf('endstream',p);if(z<0)z=s.length;if(s[z-1]=='\n')z--;if(s[z-1]=='\r')z--}
let d=b.subarray(p,z);const pr=list(o.DecodeParms);
for(const[i,f]of list(o.Filter).entries()){
if(f=='/FlateDecode'||f=='/Fl'){d=await inflate(d);const q=pr[i]?.Predictor||1;
if(q>=10){const w=Math.ceil((pr[i].Columns||1)*(pr[i].Colors||1)*(pr[i].BitsPerComponent||8)/8),bp=Math.max(1,(pr[i].Colors||1)*(pr[i].BitsPerComponent||8)>>3),n=Math.floor(d.length/(w+1)),u=new Uint8Array(n*w);
for(let r=0;r<n;r++)for(let c=0,t=d[r*(w+1)];c<w;c++){const a=c>=bp?u[r*w+c-bp]:0,e=r?u[(r-1)*w+c]:0,g=r&&c>=bp?u[(r-1)*w+c-bp]:0,x=a+e-g,A=Math.abs(x-a),B=Math.abs(x-e),C=Math.abs(x-g);u[r*w+c]=d[r*(w+1)+c+1]+(t==1?a:t==2?e:t==3?a+e>>1:t==4?(A<=B&&A<=C?a:B<=C?e:g):0)}d=u}}
else if(f=='/ASCII85Decode'||f=='/A85'){const o=[];let n=0,v=0;for(const c of d){if(c==126)break;if(c==122&&!n){o.push(0,0,0,0);continue}if(c<33||c>117)continue;v=v*85+c-33;if(++n==5){o.push(v/16777216&255,v>>>16&255,v>>>8&255,v&255);n=v=0}}if(n>1){for(let k=n;k<5;k++)v=v*85+84;o.push(...[v/16777216&255,v>>>16&255,v>>>8&255].slice(0,n-1))}d=new Uint8Array(o)}
else if(f=='/ASCIIHexDecode'||f=='/AHx')d=Uint8Array.from((bstr(d).split('>')[0].replace(/[^0-9a-f]/gi,'').match(/../g)||[]).map(h=>parseInt(h,16)));
else{d=new Uint8Array(0);break}}
const t=bstr(d);keep.set(o,t);return t};
// objects that are packed together in a stream
for(const k in pos)if(s.substr(pos[k],400).split('stream')[0].includes('/ObjStm')){const o=get({r:+k}),t=await data(o),f=get(o.First)||0,h=t.slice(0,f).trim().split(/\s+/).map(Number);for(let i=0;i+1<h.length;i+=2)if(!(pack[h[i]]?.[2]>pos[k]))pack[h[i]]=[t,f+h[i+1],pos[k]]}
for(const k in memo)if(memo[k]===null)delete memo[k];
const uni=h=>{let o='';for(let i=0;i+1<h.length;i+=2)o+=String.fromCharCode(h.charCodeAt(i)<<8|h.charCodeAt(i+1));return h.length==1?h:o},num=h=>[...h].reduce((n,c)=>n*256+c.charCodeAt(0),0);
const cmap=t=>{const m=new Map,l=lexer(t);let st=[];for(;;){const v=l.next();if(v===END)break;if(v?.op===undefined){st.push(v);continue}
if(v.op=='endbfchar')for(let i=0;i+1<st.length;i+=2){if(st[i]?.b!=null&&st[i+1]?.b!=null)m.set(num(st[i].b),uni(st[i+1].b))}
else if(v.op=='endbfrange')for(let i=0;i+2<st.length;i+=3){const a=num(st[i]?.b||''),z=Math.min(num(st[i+1]?.b||''),a+65535),d=st[i+2];for(let c=a;c<=z;c++){if(Array.isArray(d)){if(d[c-a]?.b!=null)m.set(c,uni(d[c-a].b))}else if(d?.b!=null){const u=uni(d.b),q=u.length-1;m.set(c,u.slice(0,q)+String.fromCharCode(u.charCodeAt(q)+c-a))}}}
st=[]}return m};
const win=table('windows-1252'),mac=table('macintosh'),fonts=new Map;
const font=async f=>{
if(fonts.has(f))return fonts.get(f);
const tu=get(f.ToUnicode),m=tu?.$at!=null?cmap(await data(tu)):new Map,o={two:f.Subtype=='/Type0',of:c=>m.get(c)??''};
if(o.two){const d=list(f.DescendantFonts)[0]||{},w=new Map,W=list(d.W),dw=(get(d.DW)??1000)/1000;
for(let i=0;i<W.length;){if(Array.isArray(W[i+1])){W[i+1].forEach((x,j)=>w.set(W[i]+j,get(x)/1000));i+=2}else{for(let c=W[i];c<=Math.min(W[i+1],W[i]+65535);c++)w.set(c,W[i+2]/1000);i+=3}}
o.w=c=>w.get(c)??dw}
else{const e=get(f.Encoding),base=(typeof e=='string'?e:get(e?.BaseEncoding))=='/MacRomanEncoding'?mac:win,diff={},W=list(f.Widths),first=get(f.FirstChar)||0,k=f.Subtype=='/Type3'?Math.abs(list(f.FontMatrix)[0]||.001):.001,mw=(get(get(f.FontDescriptor)?.MissingWidth)||0)||500;
let c=0;for(const x of list(e?.Differences))if(typeof x=='number')c=x;else if(typeof x=='string')diff[c++]=glyph(x.slice(1));
o.of=c=>m.get(c)??(diff[c]||(c<32?LIG[c]||'':base[c]));
o.w=c=>(W[c-first]??mw)*k}
fonts.set(f,o);return o};
const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];
const lines=[];let line='',big=0,lx=null,ly=0,page=0;
const nl=()=>{if(line.trim())lines.push({t:line.replace(/\s+/g,' ').trim(),z:big,page});line='';big=0};
const paint=async(text,res,ctm,deep)=>{
const l=lexer(text),stack=[],I=[1,0,0,1,0,0];let st=[],g={m:ctm,f:null,z:1,c:0,w:0,h:1,l:0,r:0},tm=I,tl=I;
const move=(x,y)=>{tm=tl=mul([1,0,0,1,x,y],tl)};
const put=h=>{
if(!g.f||h==null)return;
const M=mul(tm,g.m),u=Math.hypot(M[0],M[1])||1,fs=Math.abs(g.z)*Math.hypot(M[2],M[3]),x=M[4],y=M[5],dx=M[0]/u,dy=M[1]/u;
if(lx!=null){const a=(x-lx)*dx+(y-ly)*dy,p=Math.abs((x-lx)*dy-(y-ly)*dx);if(p>fs*.45||a<-fs*3)nl();else if((a>fs*.17||a<-fs*.6)&&!/\s$/.test(line))line+=' '}
let t='',w=0;const n=g.f.two?2:1;
for(let i=0;i+n<=h.length;i+=n){const c=n==2?h.charCodeAt(i)<<8|h.charCodeAt(i+1):h.charCodeAt(i);t+=g.f.of(c);w+=(g.f.w(c)*g.z+g.c+(n==1&&c==32?g.w:0))*g.h}
tm=mul([1,0,0,1,w,0],tm);const E=mul(tm,g.m);lx=E[4];ly=E[5];
line+=t;if(/[A-Za-z]/.test(t))big=Math.max(big,fs)};
for(;;){
const v=l.next();if(v===END)break;
if(v===SHUT||v===SHUTA)continue;
if(v?.op===undefined||v===null){st.push(v);continue}
const[a,b,c]=st,n=k=>typeof st[k]=='number'?st[k]:0;
switch(v.op){
case'q':stack.push({...g});break;
case'Q':if(stack.length)g=stack.pop();break;
case'cm':g.m=mul([0,1,2,3,4,5].map(n),g.m);break;
case'BT':tm=tl=I;break;
case'Tf':{const f=get(get(res?.Font)?.[String(a).slice(1)]);g.f=f?await font(f):null;g.z=n(1);break}
case'Tc':g.c=n(0);break;case'Tw':g.w=n(0);break;case'Tz':g.h=n(0)/100;break;case'TL':g.l=n(0);break;
case'Td':move(n(0),n(1));break;
case'TD':g.l=-n(1);move(n(0),n(1));break;
case'Tm':tm=tl=[0,1,2,3,4,5].map(n);break;
case'T*':move(0,-g.l);break;
case'Tj':put(a?.b);break;
case"'":move(0,-g.l);put(a?.b);break;
case'"':g.w=n(0);g.c=n(1);move(0,-g.l);put(c?.b);break;
case'TJ':for(const x of a||[])if(typeof x=='number')tm=mul([1,0,0,1,-x/1000*g.z*g.h,0],tm);else put(x?.b);break;
case'ID':{const j=text.slice(l.i+1).search(/[\s\0]EI(?=[\s\0]|$)/);l.i=j<0?text.length:l.i+1+j+3;break}
case'Do':{const x=get(get(res?.XObject)?.[String(a).slice(1)]);if(x?.Subtype=='/Form'&&deep<6){const m=list(x.Matrix);await paint(await data(x),get(x.Resources)||res,m.length==6?mul(m,g.m):g.m,deep+1)}}
}
st=[];
}};
const walk=async(n,res,deep)=>{n=get(n);if(!n||deep>30||page>=30)return;const r=get(n.Resources)||res;
if(Array.isArray(get(n.Kids))){for(const k of get(n.Kids))await walk(k,r,deep+1);return}
page++;lx=null;let t='';for(const c of list(n.Contents))t+=await data(c)+'\n';await paint(t,r,[1,0,0,1,0,0],0);nl()};
const root=get({r:+([...s.matchAll(/\/Root[\s\0]+(\d+)[\s\0]+\d+[\s\0]+R/g)].at(-1)?.[1]??-1)});
if(root?.Pages)await walk(root.Pages,null,0);
if(!page)for(const k of new Set([...Object.keys(pos),...Object.keys(pack)])){const o=get({r:+k});if(o?.Type=='/Page')await walk(o,null,0)}
return lines};
const bare=x=>x.replace(/<[^>]+>/g,'').replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d)).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
const xml=x=>bare(x.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g,'').replace(/<w:(del|instrText)\b[\s\S]*?<\/w:\1>/g,'').replace(/<(w:tab|w:br|w:cr|text:tab|text:line-break|text:s)\b[^>]*>/g,m=>/br|cr|line/.test(m)?'\n':' ').replace(/<\/(w:p|w:tc|text:p|text:h)>/g,'\n'));
const rtf=t=>t.replace(/\{\\(\*|fonttbl|colortbl|stylesheet|info|pict)[^{}]*(\{[^{}]*(\{[^{}]*\}[^{}]*)*\}[^{}]*)*\}/g,'').replace(/\\'([0-9a-f]{2})/gi,(_,h)=>new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(h,16)]))).replace(/\\u(-?\d+) ?\??/g,(_,d)=>String.fromCharCode(+d&65535)).replace(/\\(par|line|row|cell|tab)\b ?/g,'\n').replace(/\\[a-z]+-?\d* ?/gi,'').replace(/\\([{}\\])/g,'$1').replace(/[{}]/g,'');
const asLines=t=>t.split(/\r\n?|\n/).map(x=>({t:x.replace(/\s+/g,' ').trim(),z:0,page:1})).filter(x=>x.t);
// every line of the file, with its letter size when the file is a PDF
const readDoc=async(b,name='')=>{
const head=bstr(b.subarray(0,2048));
if(head.includes('%PDF'))return pdfText(b);
if(head.startsWith('PK')){const z=await unzip(b,/^(word\/(header\d*|document\d*|footer\d*)\.xml|content\.xml)$/);if(!z.length)throw Error('bad');return asLines(z.sort((a,b)=>(/header/.test(b[0])-/header/.test(a[0]))||(/footer/.test(a[0])-/footer/.test(b[0]))).map(f=>xml(f[1])).join('\n'))}
if(head.startsWith('{\\rtf'))return asLines(rtf(bstr(b)));
if(/[\0\x01-\x08]/.test(head.replace(/^(\xff\xfe|\xfe\xff)[\s\S]*/,'')))throw Error(/^\xd0\xcf\x11\xe0/.test(head)?'old':'bad');
return asLines(new TextDecoder(head.startsWith('\xff\xfe')?'utf-16le':head.startsWith('\xfe\xff')?'utf-16be':'utf-8').decode(b))};
// what a resume tells about a person, and which events fit: key, label, words in a resume, words in an event
// the first part is what you do, the second your field, the third what you look for (a person chooses that)
const T=[
['agents','AI agents',/\bagents?\b|agentic|lang ?graph|crew ?ai|autogen|\bmcp\b|tool[- ](use|calling)/gi,/\bagents?\b|agentic|\bMCP\b/i],
['llm','LLM apps',/\bllms?\b|\bgpt\b|openai|anthropic|\bclaude\b|gemini|prompt|lang ?chain|generative ai|gen ?ai/gi,/\bLLMs?\b|\bclaude\b|openai|langchain|prompts|context engineering/i],
['coding','coding with AI',/claude code|\bcursor\b|codex|copilot|vibe ?cod/gi,/codex|cursor|coding agent|claude code|code with llm|claude build|building with claude|build with claude|builder day|shipmas/i],
['rag','RAG and search',/\brag\b|retrieval|vector (db|data|search|store)|embeddings?\b|pinecone|weaviate|qdrant|chroma|semantic search|knowledge (base|graph)/gi,/knowledge|tavily|context engineering|accurate answers|what a company knows/i],
['evals','testing AI',/\bevals?\b|observability|guardrail|langsmith|langfuse|red[- ]team|hallucination/gi,/observability|\bevals?\b|guardrails|langfuse|accurate answers|testing|same tests/i],
['voice','voice AI',/voice|speech|text-to-speech|\btts\b|\bstt\b|whisper|twilio|vapi|elevenlabs|call cent/gi,/voice|phone number|vapi|elevenlabs|assemblyai/i],
['ar','AR and VR',/\b(AR(?!,? ?\d{5})|VR|XR)\b|[Aa]ugmented reality|[Vv]irtual reality|[Ss]patial computing|Unity|Unreal|WebGL|[Tt]hree\.js|Lens Studio|Spectacles/g,/\b(AR|VR)\b|headset/],
['ml','machine learning',/machine learning|deep learning|pytorch|tensorflow|scikit|keras|neural net|fine[- ]?tun|hugging ?face|reinforcement|computer vision|\bnlp\b|data scien/gi,/fine-tune|post-training|open models?|\bpapers?\b|\bresearch\b|\bRL\b|serve llms|serving an open llm|new models/i],
['data','data',/\bsql\b|data (engineer|pipeline|warehouse|model|analy|platform)|\betl\b|airflow|\bdbt\b|\bspark\b|snowflake|databricks|bigquery|clickhouse|kafka|tableau|power ?bi|looker|pandas/gi,/airflow|\bdbt\b|clickhouse|\bdata (engineering|teams?|apps|salon|\+|& ai)|for data/i],
['infra','cloud and servers',/\baws\b|azure|\bgcp\b|google cloud|kubernetes|docker|terraform|devops|ci\/cd|\bsre\b|site reliability|\blinux\b|mlops|infrastructure/gi,/infra\b|kubernetes|\bGPUs?\b|\bAWS\b|\bSRE\b|production systems|deploys|durable|serv(e|ing) (llms|an open)|run(ning)? ai agents in production|where the code/i],
['web','web and apps',/\breact|next\.?js|typescript|javascript|node\.?js|\bvue\b|angular|svelte|full[- ]?stack|front[- ]?end|back[- ]?end|\bswift\b|kotlin|flutter|supabase|firebase/gi,/website|\bapps?\b|interfaces|supabase|\bAPI\b|mini game|prototypes/i],
['soft','software',/software (engineer|develop)|\bpython\b|\bjava\b|golang|\brust\b|c\+\+|c#|web develop|programm|computer science|coding bootcamp/gi,/hack|engineers?\b|developers?|bring a laptop|\bcode\b|build (an|a|with|something|ai)/i],
['fde','forward deployed work',/forward[- ]deployed|solutions? (engineer|architect|consult)|sales engineer|customer engineer|field engineer|implementation (engineer|consult|special|manag)|technical account/gi,/forward deployed|solutions engineer|sales engineer/i],
['design','design',/figma|\bux\b|\bui\b|user experience|(product|graphic|visual|interaction) design|photoshop|illustrator|design system|prototyp/gi,/\bdesign(ers?)?\b/i],
['product','product',/product (manag|owner|lead|strateg|market)|\broadmap|\bprd\b|user research|\bscrum\b/gi,/product leaders|productcon|lead products|working products|live products/i],
['security','security',/cyber ?security|information security|infosec|\bsoc ?2\b|penetration test|owasp|\bsiem\b/gi,/secur(ity|ing)/i],
['open','open source',/open[- ]source|maintainer/gi,/open source|open models?|open llm|lm studio|red hat/i],
['startup','startups',/startups?\b|co-?founder|\bfounder\b|founding|entrepreneur|y combinator|accelerator/gi,/startups?\b|founders?\b/i],
0,
['health','healthcare',/health ?care|medical|clinic|hospital|\bpatients?\b|nurs(e|ing)|pharma|biotech|\behr\b|hipaa/gi,/healthcare|patient/i],
['finance','finance',/financ(e|ial)|\bbank(s|ing)?\b|fintech|trading|\bequity\b|accounting|accountant|insurance|payments|hedge fund|audit/gi,/fintech|banking|finance\b|nasdaq|stripe/i],
['law','law and policy',/\blegal|\blaw\b|attorney|paralegal|lawyer|compliance|public policy|governance|regulat/gi,/\blegal\b|\brisk\b|governance|contracts|ai safety|how dangerous|race and who/i],
['sales','sales',/\bsales\b|account (exec|manag)|customer success|business development|\bcrm\b|hubspot|quota|go-to-market|\bgtm\b/gi,/\bsales\b|\bGTM\b/i],
['media','marketing and media',/marketing|\bbrand|advertis|social media|\bseo\b|copywrit|journalis|public relations|video (edit|produc)|content (strat|market|creat)/gi,/\bmedia\b|advertising|marketing|creators/i],
['retail','shops and brands',/\bretail|e-?commerce|shopify|fashion|merchandis|consumer (goods|brand|product)|\bcpg\b|store manager/gi,/commerce|\bshop\b|\bCPG\b|consumer brands|fashion/i],
['homes','real estate',/real estate|property manag|construction|leasing|\bbroker/gi,/real estate|renting/i],
['people','hiring and HR',/recruit|human resources|\bhr\b|talent (acqui|manag|partner)|people operations/gi,/\bHR\b|recruiters/i],
['city','city and community',/non-?profit|government|public sector|\bcivic|city (agency|council|of new york)|community (organiz|manag|program|develop|outreach)|social work|urban plan/gi,/city problems|nycedc|\brace\b/i],
['games','games',/game (develop|design|engine)|video games?|esports|unity|unreal/gi,/mini game|esports|live game/i],
0,
['job','a new job',null,/hiring|looking for a new role|looking for roles|hiring or looking|recruiters|key hire|first developer|start of a tech career|want to enter the field|who hire|talent mixer|join a startup/i],
['team','a co-founder or a team',null,/co-?founder|help people find a team|join a startup|key hire|hackathon|build day/i],
['money','investors',null,/investors?|funders|\bcapital\b|pitch/i],
['learn','new skills',null,/workshop|\bclass\b|bootcamp|hands-on|talks? (on|start|is|covers)|explain|beginner|show how|academy|reading group/i],
['easy','an easy start with AI',null,/anyone curious|anyone in tech|new people|beginner|no reading needed|just talk|people from (ai|tech)|about half the guests|comedians|open discussion|ai seminars|start of a tech career/i],
];
const TK=T.filter(Boolean),part=k=>{let p=0;for(const t of T){if(!t)p++;else if(t[0]==k)return p}};
const topicOf=Object.fromEntries(TK.map(t=>[t[0],t]));
// how strongly the text speaks about every topic, from 1 to 3; the first lines, with the job title, count most
const topics=text=>{const o={},head=text.split('\n').slice(0,4).join('\n');for(const[k,,r]of TK){if(!r)continue;const m=text.match(r)||[],kinds=new Set(m.map(x=>x.toLowerCase())).size,n=m.length;
const w=head.match(r)?3:part(k)==1?n>=6||n>=4&&kinds>1?3:n>=3||kinds>1?2:0:n>=6||kinds>=4?3:n>=3||kinds>=2?2:n?1:0;
if(w)o[k]=w}
if(!['agents','llm','rag','ml','data','infra','web','soft','fde'].some(k=>o[k]))o.easy=1;
return o};
// the events that fit the chosen topics best, each with its reasons
const rate=(on,list)=>{
const has=list.map(e=>TK.map(([k,,,r])=>r.test(e.n)?1.5:r.test(e.what)?1:0)),N=list.length||1,own=Object.keys(on).filter(k=>part(k)<2).length;
const rare=TK.map((_,j)=>Math.min(2.6,Math.max(.5,Math.log(N/(1+has.filter(h=>h[j]).length)))));
const out=list.map((e,i)=>{const why=TK.map(([k,l],j)=>[(on[k]||0)*has[i][j]*rare[j]*(part(k)==2?1.2:1),k]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]);
let s=0;why.forEach(([v],n)=>s+=v/(n+1)**.6);if(e.top&&s)s+=1;
return{id:e.id,s,why:why.filter(x=>x[0]>why[0][0]*.3).slice(0,3).map(x=>x[1])}});
const l=out.filter(x=>x.s>0).sort((a,b)=>b.s-a.s),top=l[0]?.s||0,most=Math.round(N*.24);
const cut=Math.min(Math.max(top*.36,l[most]?.s||0,1.2),l[Math.min(8,l.length)-1]?.s||0);
return new Map(l.map(x=>[x.id,{s:x.s/top,why:x.why,yes:x.s>=cut}]))};
// the name and the job title, as far as they can be found
const ROLE=/engineer|developer|designer|manager|analyst|scientist|architect|consultant|founder|director|lead\b|specialist|coordinator|nurse|teacher|marketer|recruiter|attorney|lawyer|student|researcher|producer|writer|editor|accountant|associate|assistant|officer|strategist|administrator|technician|intern\b|founding|head of|president|advisor|representative|executive/i;
// the words a job title starts with, for a line that holds the name and the title together
const TW=/\s+(?=(?:AI|ML|Senior|Sr|Junior|Lead|Staff|Principal|Full|Front|Back|Software|Data|Product|Project|Program|Machine|Applied|Forward|Solutions?|Sales|Marketing|Account|Business|Registered|Licensed|Certified|Graphic|Creative|UX|UI|Web|Mobile|Cloud|Security|Research|Operations|Customer|Community|Store|Office|Executive|Financial|Legal|Civil|Mechanical|Electrical|Technical|Digital|Content|Human|Talent|Chief|Head|Founding|Co-?founder|Founder|Engineer|Developer|Designer|Manager|Analyst|Scientist|Architect|Consultant|Director|Specialist|Coordinator|Nurse|Teacher|Recruiter|Attorney|Lawyer|Student|Researcher|Producer|Writer|Editor|Accountant)\b)/;
const who=lines=>{
let first=lines.filter(l=>l.page==1).slice(0,60).map(l=>({...l,t:l.t.replace(/[‐‑]/g,'-')}));const big=Math.max(...first.map(l=>l.z),0),cap=w=>w==w.toUpperCase()&&w.length>3?w[0]+w.slice(1).toLowerCase():w;
const clean=t=>t.split(/\s*[|•·,–—]\s*|\s{3,}/)[0].trim(),person=t=>/^[\p{L}][\p{L}'’.-]*( [\p{L}][\p{L}'’.-]*){1,3}$/u.test(t)&&!ROLE.test(t)&&!/resume|curriculum|vitae|summary|experience|education|skills|profile|contact|about|university|college|street|avenue|new york|projects|objective|linkedin|github/i.test(t)&&t.split(' ').every(w=>/^\p{Lu}/u.test(w)||/^(de|da|del|di|van|von|bin|al|la|le)$/i.test(w));
if(!first.slice(0,8).some(l=>person(clean(l.t))))first=first.flatMap((l,i)=>{const c=i<8&&ROLE.test(l.t)?l.t.search(TW):-1;return c>0&&person(l.t.slice(0,c))&&!TW.test(' '+l.t.slice(0,c))?[{...l,t:l.t.slice(0,c)},{...l,z:0,t:l.t.slice(c).trim()}]:[l]});
const name=[...first.filter(l=>big&&l.z>=big*.9),...first.slice(0,8)].map(l=>clean(l.t).replace(/^((?:\p{L} ){3,}\p{L})$/u,m=>m.replace(/ /g,''))).map(t=>t.split(' ').slice(0,4).join(' ')).find(person)||'';
const at=first.findIndex(l=>name&&fold(l.t).includes(fold(name))),near=first.slice(Math.max(0,at),Math.max(0,at)+7).flatMap(l=>l.t.replace(name,'').split(/\s*[|•·]\s*|\s+[–—-]\s+|,\s+(?=at\b)|\s+at\s+|\s{3,}/));
const role=near.map(t=>t.trim()).find(t=>ROLE.test(t)&&t.length<46&&t.split(' ').length<7&&!/[@.:;]|\d{3}/.test(t))||'';
return{name:name.split(' ').map(w=>w.split('-').map(cap).join('-')).join(' '),role:role.replace(/,$/,'').split(' ').map(cap).join(' ')}};
// the saved plan: one entry per event, plus your own plans (o) and your card (me); the newest change wins
const PK='nyc-ai-events-plan',str=(v,n)=>typeof v=='string'?v.slice(0,n):'',one=(v,a)=>a.includes(v)?v:'';
const isDay=v=>/^\d{4}-\d\d-\d\d$/.test(v),isTime=v=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v);
const tidy=o=>{
if(!o||!(o.t>0))return null;
if(o.x)return{x:1,t:+o.t};
if(o.me)return{me:1,t:+o.t,n:str(o.n,80),r:str(o.r,80),say:str(o.say,700),src:str(o.src,120),on:Object.fromEntries(Object.entries(o.on||{}).filter(([k,w])=>topicOf[k]&&w>0).map(([k,w])=>[k,Math.min(3,+w)])),ai:Object.fromEntries(Object.entries(o.ai||{}).filter(([k,v])=>/^[\w-]{1,100}$/.test(k)&&v).slice(0,40).map(([k,v])=>[k,{w:str(v.w,160),s:str(v.s,300)}]))};
if(![o.s,o.e].every(isTime)||!str(o.n,1))return null;
if(o.o)return o.s<o.e?{o:1,t:+o.t,n:str(o.n,80),s:o.s,e:o.e,a:o.a?1:0,d:(Array.isArray(o.d)?o.d:[]).filter(d=>d>=0&&d<7),no:(Array.isArray(o.no)?o.no:[]).filter(isDay).slice(-400)}:null;
if(!/^https:\/\//.test(o.u))return null;
return{t:+o.t,n:str(o.n,200),u:str(o.u,600),s:o.s,e:o.e,w:str(o.w,200),p:str(o.p,80),g:str(o.g,160),k:str(o.k,60),r:o.r?1:0,go:one(o.go,['y','n']),cmp:one(o.cmp,['a','s','b']),saw:str(o.saw,2000),met:str(o.met,500),by:isDay(o.by)?o.by:'',ok:o.ok?1:0,paid:str(o.paid,12)};
};
const merge=(mine,other)=>{const o={...mine};for(const k in other||{}){const y=/^[\w-]{1,100}$/.test(k)&&tidy(other[k]);if(y&&!(o[k]?.t>=y.t))o[k]=y}return o};
let plan={},stores=true;
const load=()=>{try{return JSON.parse(localStorage.getItem(PK))?.items||{}}catch(_){return{}}};
const store=()=>{for(const k in plan)if(plan[k].x&&Date.now()-plan[k].t>1e10)delete plan[k];try{localStorage.setItem(PK,JSON.stringify({v:1,items:plan}));stores=true}catch(_){stores=false}};
plan=merge({},load());store();
const items=()=>Object.keys(plan).filter(id=>!plan[id].x&&!plan[id].o&&!plan[id].me).map(id=>{const{n,u,s,e,w,p,g,k}=by[id]||plan[id];return{...plan[id],id,n,u,s,e,w,p,g,k}}).sort(order);
const ahead=()=>items().filter(i=>i.e>=now);
const has=id=>!!plan[id]&&!plan[id].x;
const loose=i=>/week|days|until|no date/i.test(i.k);
const clash=(a,list)=>loose(a)?[]:list.filter(b=>b.id!=a.id&&!loose(b)&&a.s<b.e&&b.s<a.e);
const write=(id,o)=>{plan[id]={...o,t:newT()};store();later()};
const change=(id,o)=>write(id,{...plan[id],...o});
const card0=({n,u,s,e,w,p,g,k})=>tidy({n,u,s,e,w,p,g,k,t:Date.now()});
// The changes to the saved events. The buttons on the page and the assistant both go through these.
// Each one checks first, and a refusal is {ok:false, reason, field} with nothing changed.
const NOID='No event on this list has that ID. Look the event up first and use its event_id.';
const saveOne=(id,then)=>{
const e=by[id];
if(!e)return{ok:false,reason:NOID,field:'event_id'};
const c=clash(e,ahead());
if(has(id))return{ok:true,was:true,e,c};
write(id,card0(e));then?.();fresh();
return{ok:true,e,c};
};
const dropOne=id=>{
if(!has(id))return{ok:false,reason:'That event is not on My plan.',field:'event_id'};
const old=plan[id];
write(id,{x:1});fresh();
return{ok:true,old};
};
// a card with the visitor's own steps or notes on it
const noted=p=>!!(p.r||p.go||p.cmp||p.saw||p.met||p.by||p.ok||p.paid);
// the plan changes with every write, so the time of the newest one is its version; newT() gives a write a time after every earlier one
const planVersion=()=>Math.max(0,...Object.values(plan).map(p=>+p.t||0));
const newT=()=>Math.max(Date.now(),planVersion()+1);
// Taking every saved event off at once cannot be undone. clearCheck only looks, and it is the one
// check for it: the page's button, the assistant's dialog and clearAll itself all call it first.
const clearCheck=v=>{
const l=items(),version=planVersion();
if(!l.length)return{ok:false,reason:'My plan has no saved events, so there is nothing to remove.'};
if(v!=null&&v!==version)return{ok:false,reason:'My plan changed after it was read. Read it again and ask the visitor again.',field:'expectedVersion',version};
return{ok:true,total:l.length,with_notes:l.filter(noted).length,names:l.map(i=>i.n),version};
};
const clearAll=v=>{
const c=clearCheck(v);
if(!c.ok)return c;
const t=newT();
for(const i of items())plan[i.id]={x:1,t};
store();later();fresh();
return{ok:true,removed:c.total,names:c.names,version:planVersion()};
};
const toggle=(id,btn)=>{
if(has(id)){const{old}=dropOne(id);toast('Removed from My plan.','Undo',()=>{write(id,old);fresh()});return}
const r=saveOne(id,()=>fly(btn));
if(!r.ok)return;
const e=r.e,h=e.hit?.[0],x=r.c[0]?.n||h&&(h.t||'your calendar');
if(x&&tab!='calendar')toast(`Saved. It is at the same time as ${x}.`,'See the day',()=>seeDay(ymd(e.s)));
else toast(x?`Saved. It is at the same time as ${x}.`:'Saved to My plan.','Open plan',()=>to('plan'));
};

// your own calendar: busy times stay in this browser, and Google Calendar is read again on every visit
const CK='nyc-ai-events-cal',lastDay=ev.at(-1).s,edge=ds(dn(lastDay.slice(0,7)+'-28')+4).slice(0,8)+'01';
let cl=null,kept0=null,hide=new Set,own=[],busyOn=new Map,mcp=null,reading=false;
const plans=()=>Object.keys(plan).filter(id=>plan[id].o);
const using=()=>!!(cl||plans().length);
const keyOf=b=>b.s+'|'+(b.t||'');
const keep=()=>{const c=cl?{...cl,list:cl.src=='file'?cl.list:[]}:kept0&&{src:'google',cals:kept0,list:[]};try{c?localStorage.setItem(CK,JSON.stringify({v:1,cl:c,hide:[...hide].slice(-500)})):localStorage.removeItem(CK)}catch(_){}};
// the hours of an event that must be free; a conference takes the working day, and open weeks and deadlines are not checked
const slots=e=>{if(/until|week|no date/i.test(e.k))return[];if(!/days/i.test(e.k))return[[e.s,e.e]];const l=[];if(e.conf)for(let n=dn(e.s);n<=dn(e.e);n++)l.push([ds(n)+'T09:00',ds(n)+'T17:00']);return l};
// every time of one of your own plans, with weekly ones written out
const times=(id,p=plan[id])=>{const l=[],len=dn(p.e)-dn(p.s),add=n=>{const d=ds(n);if(!p.no.includes(d))l.push({s:d+p.s.slice(10),e:ds(n+len)+p.e.slice(10),t:p.n,o:id,...(p.a&&{a:1}),...(p.d.length&&{w:1})})};
if(!p.d.length)add(dn(p.s));else for(let n=Math.max(dn(p.s),dn(now)-1);n<dn(edge);n++)if(p.d.includes(dow(n)))add(n);
return l};
const check=()=>{
own=(cl?cl.list.filter(b=>cl.cals[b.c]?.on&&!hide.has(keyOf(b))):[]).concat(plans().flatMap(id=>times(id))).sort(order);
busyOn=new Map;
for(const b of own)for(let n=dn(b.s),z=Math.min(n+400,dn(b.e)-(b.e.endsWith('T00:00')?1:0));n<=z;n++){const d=ds(n);busyOn.has(d)?busyOn.get(d).push(b):busyOn.set(d,[b])}
for(const e of Object.values(by)){const l=slots(e);e.ask=l.length>0;e.got=own.some(b=>b.m?.includes(e.id));e.hit=own.filter(b=>!b.m?.includes(e.id)&&l.some(([s,z])=>s<b.e&&b.s<z))}
};
const fits=e=>e.got||!e.ask||!e.hit.length;
const dayBusy=d=>busyOn.get(d)||[];
const busyText=d=>{
const l=dayBusy(d),a=d+'T00:00',z=ds(dn(d)+1)+'T00:00',m=[],w=l.find(b=>b.s<=a&&b.e>=z);
if(!l.length)return'You are free all day';
if(w)return`${w.t||'Busy'}, all day`;
for(const b of l){const s=b.s<a?a:b.s,e=b.e>z?z:b.e,p=m.at(-1);if(p&&s<=p[1])p[1]=e>p[1]?e:p[1];else m.push([s,e])}
return'You are busy '+and([...m.slice(0,3).map(([s,e])=>e==z?`from ${clock(s).t} ${clock(s).p}`:span(s,e)),...(m.length>3?['more']:[])]);
};
const fitWord=(d,es)=>{if(!dayBusy(d).length)return['Free','go'];const l=es.filter(e=>e.ask),n=l.filter(fits).length;return!l.length?['','']:n==l.length?['All fit','go']:n?['Some fit','']:['None fit','off']};
const hours=b=>b.a||dn(b.e)-dn(b.s)>1?'all day':span(b.s,b.e);
const calNote=e=>{if(!using())return'';if(e.got)return'<p class="cn go">In your calendar</p>';const h=e.ask&&e.hit[0];return h?`<p class="cn off">Same time as ${esc(h.t||'a busy time')}, ${hours(h)}${e.hit.length>1?`, and ${e.hit.length-1} more`:''}</p>`:''};
// find the events that are already in the calendar, by link or by name on the same day, then forget the descriptions
const match=list=>{
const l=ev.map(e=>({id:e.id,d:ymd(e.s),n:fold(e.n),u:e.u.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,'').toLowerCase()}));
return list.map(({x,...b})=>{const t=fold(b.t||''),y=(x||'').toLowerCase(),m=l.filter(e=>y.includes(e.u)||e.d==ymd(b.s)&&t.length>7&&(t.includes(e.n)||e.n.includes(t))).map(e=>e.id);return m.length?{...b,m}:b});
};
const apply=()=>{check();keep();drawCon();drawEvents();if(tab=='conferences')drawConf();if(tab=='plan')drawPlan();if(tab=='calendar')drawMonth()};
const told=(m,link)=>{const p=$('cst');p.textContent=m;if(link){p.append(' ',Object.assign(document.createElement('a'),{href:link,textContent:'Open your connectors'}))}};
const usual=n=>!/holiday|birthday|feriado|anivers/i.test(n);
const found=n=>`Done. ${many(n,'busy time')} found. Press Done to see your days.`;
const readFiles=async fs=>{
const cals=[],list=[],lo=ymd(now),hi=ds(dn(now)+400);
told('Reading the file…');
try{for(const f of fs){const b=new Uint8Array(await f.arrayBuffer());
for(const[n,t]of b[0]==80&&b[1]==75?await unzip(b):[[f.name,new TextDecoder().decode(b)]]){const r=readIcs(t,n);if(!r.ok)continue;for(const x of spread(r.events,lo,hi))list.push({...x,c:cals.length});cals.push({n:r.name||n,on:usual(r.name+n)})}}}
catch(_){cals.length=0}
if(!cals.length){told('This file could not be read. Choose the .ics or .zip file that your calendar gave you.');return}
cl={src:'file',at:ymd(now),cals,list:match(list.slice(0,6000))};kept0=null;hide.clear();told(found(list.length));apply();
};
// Google Calendar, through the viewer's own Claude connector
const call=async(tool,input)=>(await mcp.callTool('Google Calendar',tool,input)).payload||{};
const readCal=async(id,c)=>{
const out=[];let name='',size=100,next;
do{let r;
while(!r)try{r=await call('list_events',{...(id&&{calendarId:id}),startTime:ymd(now)+'T00:00:00',endTime:edge+'T00:00:00',timeZone:NY,pageSize:size,orderBy:'startTime',...(next&&{pageToken:next})})}catch(x){if(x?.code!='response_too_large'||size<6)throw x;size>>=1}
name=r.summary||name;out.push(...(r.events||[]));next=r.nextPageToken;if(next)told(`Reading your calendar… ${out.length} entries so far.`)}while(next&&out.length<5000);
return{name,list:spread(out.map(fromGoogle),ymd(now),edge).map(x=>({...x,c}))};
};
const SITE='https://claude.ai/customize/connectors';
const trouble=c=>c=='server_not_connected'?['Google Calendar is not connected to your Claude account yet. Connect it there, then press the button again.',SITE]
:c=='needs_reauth'||c=='selection_required'?['Google Calendar needs you to sign in again. Do that there, then press the button again.',SITE]
:/not_in_manifest|approval|consent|denied|not_granted/.test(c)?['You did not allow it, so nothing was done. To change that, reload the page and press the button again.']
:c=='blocked_by_policy'?['Your organization does not allow this. You can use a calendar file.']
:['Google Calendar did not answer. Try again in a minute, or use a calendar file.'];
const google=async()=>{
if(reading||!mcp)return;
reading=true;told('Reading your calendar…');
try{
const main=await readCal('',0),old=cl?.src=='google'?cl.cals:kept0||[];
const all=((await call('list_calendars',{pageSize:100})).calendars||[]).filter(c=>usual(c.summary+c.id)&&c.id!=main.name&&c.summary!=main.name);
const cals=[{id:'',n:main.name||'Main calendar',on:old[0]?.on??true},...all.map(c=>({id:c.id,n:c.summary||c.id,on:!!old.find(o=>o.id==c.id)?.on}))];
let list=main.list;
for(let c=1;c<cals.length;c++)if(cals[c].on){list=list.concat((await readCal(cals[c].id,c)).list);cals[c].got=1}
cl={src:'google',at:now,cals,list:match(list)};kept0=null;told(found(list.length));
}catch(x){told(...trouble(x?.code||''))}
reading=false;apply();
};
const drawCon=()=>{
const g=cl?.src=='google';
$('cgo').hidden=!mcp;$('cg').textContent=g?'Read it again':'Connect Google Calendar';
$('cfl').firstChild.data=cl?.src=='file'?'Choose another file':'Choose a file';
$('ccals').hidden=!cl;$('ccals').innerHTML=cl?`<h3>Calendars that count</h3>${cl.cals.map((c,i)=>`<label class="chk"><input type="checkbox" data-cal="${i}"${c.on?' checked':''}><span>${esc(c.n)}</span></label>`).join('')}`:'';
$('crm').hidden=!cl;
$('mycal').textContent=cl?'My calendar is on':'Connect my calendar';$('fits').hidden=!using();document.body.classList.toggle('busy',using());
};
$('mycal').onclick=()=>{told('');drawCon();$('cdlg').showModal()};
$('cdone').onclick=()=>$('cdlg').close();
$('cg').onclick=()=>google();
$('cfile').onchange=x=>{const l=[...x.target.files];x.target.value='';if(l.length)readFiles(l)};
$('crm').onclick=()=>{cl=kept0=null;hide.clear();told('Removed. Nothing of it is left here. The plans you added yourself stay.');apply()};
$('cdlg').addEventListener('change',x=>{const i=x.target.dataset.cal;if(i==null||!cl)return;const c=cl.cals[i];c.on=x.target.checked;if(c.on&&cl.src=='google'&&i>0&&!c.got)google();else apply();$('ccals').querySelector(`[data-cal="${i}"]`)?.focus()});
try{const s=JSON.parse(localStorage.getItem(CK));if(s){
for(const h of Array.isArray(s.hide)?s.hide:[])if(typeof h=='string')hide.add(h);
if(s.cl&&Array.isArray(s.cl.cals))cl={src:one(s.cl.src,['file','google'])||'file',at:s.cl.at,cals:s.cl.cals.map(c=>({id:str(c.id,300),n:str(c.n,200),on:!!c.on})),list:(s.cl.list||[]).filter(b=>isTime(b.s)&&isTime(b.e))};
if(cl?.src=='google'){kept0=cl.cals;cl=null}
}}catch(_){}

// a flash card: time, name, place and price on the front, what happens there on the back
const TURN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 0 1 13-5.1L20 9.4M20.2 4.4v5h-5M19.5 12a7.5 7.5 0 0 1-13 5.1L4 14.6M3.8 19.6v-5h5"/></svg>';
const saveBtn=e=>`<button class="save" data-id="${e.id}" aria-label="Save ${esc(e.n)}" aria-pressed="false"><svg viewBox="0 0 22 30" preserveAspectRatio="none" aria-hidden="true"><path d="M2 0v27l9-7 9 7V0"/></svg><span>Save</span></button>`;
const dates=e=>undated(e)?'2027, no date yet':ymd(e.s)==ymd(e.e)?day(e.s)+(/all day/i.test(e.k)?'':', '+(e.k||span(e.s,e.e))):`${md(e.s)}–${e.s.slice(5,7)==e.e.slice(5,7)?+e.e.slice(8,10):md(e.e)}`;
const nb=s=>esc(s).replace(/ (?=\d|AM|PM)/g,'&nbsp;');
const side=new Map();
const pills=e=>(e.l.includes('a')?'<span class="pill a">Projects</span> ':'')+(e.l.includes('b')?'<span class="pill b">Founders</span> ':'')+(e.conf?'<span class="pill">Conference</span> ':'')+(e.z?'<span class="pill">Hackathon</span> ':'')+(e.pv?`<span class="pill">${e.pv.name}</span> `:'')+(e.you?'<span class="pill you">For you</span> ':'')+(e.top?'<span class="pill top">Top pick</span>':'');
// the amount or the prize stands out, "not posted" does not
const win=z=>{const[,a,b]=/^(\$[\d,]+\+?|[^,]+),? ?(.*)$/.exec(z);return/\bnot?\b/i.test(a)?esc(z):`<b>${esc(a)}</b> ${esc(b)}`};
const whyNote=e=>e.you&&e.why.length?`<p class="why">Fits you: ${e.why.map(k=>topicOf[k][1]).join(', ')}</p>`:'';
const me=()=>has('me')?plan.me:null;
// with Google Calendar connected the app adds an event itself, otherwise a link opens Google's own page
const gl=i=>mcp&&cl?.src=='google'?`<button class="plain" data-gadd="${i.id}">Add to Google Calendar</button>`:`<a href="${esc(cal(i))}">Add to Google Calendar</a>`;
let all=false;
const card=(e,o={})=>{
const t=e.conf?dates(e):(o.date?day(e.s)+', ':'')+(e.k||span(e.s,e.e)),over=side.get(e.id)??!!(all||o.over);
return`<article class="card ${e.l}${e.conf?' conf':''}${over?' over':''}${using()&&!fits(e)?' off':''}" data-e="${e.id}"${o.d?` data-d="${o.d}"`:''} aria-label="${esc(e.n)}"><button class="turn" data-turn="${e.id}" aria-label="Turn over ${esc(e.n)}" aria-pressed="${over}">${TURN}</button>
<div class="face front"><div class="up"><p class="when">${nb(t)} ${pills(e)}</p><h3>${esc(e.n)}</h3>${calNote(e)}</div>
<div class="low"><p>${esc(e.w)}</p><p><b>${esc(e.p)}</b> ${esc(e.g)}</p>${e.z?`<p>${win(e.z)}</p>`:''}${e.pv?`<p>${esc(e.pv.how)}</p>`:''}${e.hi?`<span class="bar"><i style="left:${Math.min(e.lo/30,97)}%;width:${(e.hi-e.lo)/30}%"></i></span>`:''}</div></div>
<div class="face back"><div class="up"><p class="nm">${esc(e.n)}</p><p>${esc(e.what)}${e.note?' '+esc(e.note):''}</p>${whyNote(e)}</div><div class="low"><a class="btn full" href="${esc(e.u)}">Event page</a>${undated(e)||/until/i.test(e.k)?'':`<button data-see="${ymd(e.s)<ymd(now)?ymd(now):ymd(e.s)}">See the day</button>`}</div></div>${saveBtn(e)}</article>`};
const turn=(c,over)=>{
const set=()=>{c.classList.toggle('over',over);c.querySelector('.turn').setAttribute('aria-pressed',over)};
if(calm||!c.animate){set();return}
const p='perspective(900px) ';
c.animate([{transform:p+'rotateY(0)'},{transform:p+'rotateY(90deg)'}],{duration:130,easing:'ease-in'}).onfinish=()=>{set();c.animate([{transform:p+'rotateY(-90deg)'},{transform:p+'rotateY(0)'}],{duration:210,easing:'cubic-bezier(.2,.8,.3,1.2)'})};
};
const press=x=>{const b=x.target.closest('button');if(!b)return;const c=b.closest('.card');if(b.dataset.turn){const over=!c.classList.contains('over');side.set(b.dataset.turn,over);turn(c,over)}else if(b.dataset.id)toggle(b.dataset.id,b);else if(b.dataset.see)seeDay(b.dataset.see);else if(b.dataset.gadd)addG(b.dataset.gadd);else return b};

// the small 3D pickup: points are car units (x forward, y left, z up), seen by a camera that looks down at the page
const TILT=.78,RISE=Math.sqrt(1-TILT*TILT),SUN=[-.46,-.3,.83];
const RED=[230,60,46],GLASS=[84,160,248],TYRE=[38,35,34],PLATE=[250,196,46],LAMP=[255,244,214],TAIL=[255,120,96],PAPER=[255,255,255];
const ring=(x0,x1,y,z,c)=>[[x1,-y+c,z],[x1,y-c,z],[x1-c,y,z],[x0+c,y,z],[x0,y-c,z],[x0,-y+c,z],[x0+c,-y,z],[x1-c,-y,z]];
const loft=(a,b)=>a.map((p,i)=>{const j=(i+1)%a.length;return[p,a[j],b[j],b[i]]});
const BODY=(()=>{const a=ring(-9.4,9.2,5.3,1.5,1.4),b=ring(-10,10,6,3.2,1.6),c=ring(-9.8,9.5,5.7,6.2,1.6);return[...loft(a,b),...loft(b,c),c]})();
const CAB=(()=>{const a=ring(-.6,8.9,5.5,6.2,1.1),b=ring(.1,6,4.6,12.8,.9),c=ring(.8,5.2,4,13.4,.8);return[...loft(a,b),...loft(b,c),c]})();
const on=(a,b,c,d,u0,u1,v0,v1)=>{const p=(u,v)=>[0,1,2].map(i=>(a[i]*(1-u)+b[i]*u)*(1-v)+(d[i]*(1-u)+c[i]*u)*v);return[p(u0,v0),p(u1,v0),p(u1,v1),p(u0,v1)]};
const f0=CAB[0],sl=CAB[2],bk=CAB[4],sr=CAB[6],bf=BODY[8],br=BODY[12];
const PANES=[on(...f0,-.02,1.02,.2,.88),on(...sl,.1,.62,.22,.86),on(...bk,.12,.88,.34,.82),on(...sr,.38,.9,.22,.86)];
const NOSE=[[on(...bf,.02,.2,.28,.72),LAMP],[on(...bf,.8,.98,.28,.72),LAMP],[on(...bf,.32,.68,.12,.6),PLATE]];
const REAR=[[on(...br,.02,.18,.3,.74),TAIL],[on(...br,.82,.98,.3,.74),TAIL],[on(...br,.1,.46,-.28,.12),PLATE]];
const disc=(n,f)=>Array.from({length:n},(_,i)=>f(i/n*Math.PI*2));
const drawCar=(g,x,y,k,th,o={})=>{
const C=Math.cos(th),S=Math.sin(th),ro=o.roll||0,pi=o.pitch||0;
const world=([a,b,c],firm)=>{if(!firm){const h=c-2;c+=b*ro+a*pi;a-=h*pi;b-=h*ro}return[a*C-b*S,a*S+b*C,c]};
const flat=p=>[x+p[0]*k,y-(p[1]*TILT+p[2]*RISE)*k];
const path=l=>{g.beginPath();l.forEach((p,i)=>g[i?'lineTo':'moveTo'](...p));g.closePath()};
const face=(pts,col,firm,lift=0)=>{
const w=pts.map(p=>world(p,firm)),[a,b,c]=w,u=[0,1,2].map(i=>b[i]-a[i]),v=[0,1,2].map(i=>c[i]-b[i]);
const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],m=Math.hypot(...n)||1;
if(-n[1]*RISE+n[2]*TILT<=0)return;
const l=(n[0]*SUN[0]+n[1]*SUN[1]+n[2]*SUN[2])/m,q=.66+.4*Math.max(-.35,l)+lift;
g.fillStyle=g.strokeStyle=`rgb(${col.map(c=>Math.round(q<1?c*q:c+(255-c)*Math.min(.5,(q-1)*1.6)))})`;g.lineWidth=.6;g.lineJoin='round';
path(w.map(flat));g.fill();g.stroke();
};
// shadow on the road, longer on the side away from the sun
const foot=[[10,-6.4],[10,6.4],[-10.6,6.4],[-10.6,-6.4]].map(([a,b])=>[a*C-b*S,a*S+b*C]);
for(const[h,s,q]of[[0,1.12,.12],[1.5,1.08,.1],[3.4,1.04,.09],[5.6,1,.08],[8,.93,.06],[10.5,.84,.05]]){g.fillStyle=`rgba(25,18,12,${q})`;path(foot.map(p=>flat([p[0]*s+h*.62,p[1]*s+h*.22,0])));g.fill()}
if(o.night){for(const b of[-3.8,3.8]){const a=flat(world([10,b,0],1)),e=flat(world([36,b*1.5,0],1)),r=g.createRadialGradient(...a,1,...a,Math.hypot(e[0]-a[0],e[1]-a[1]));r.addColorStop(0,'rgba(255,232,160,.62)');r.addColorStop(1,'rgba(255,232,160,0)');g.fillStyle=r;path([[10,b-1],[36,b*1.5-7],[36,b*1.5+7],[10,b+1]].map(p=>flat(world([...p,0],1))));g.fill()}}
const near=C<0?1:-1,front=-S>0;
const wheel=(a,s)=>{const y0=5.5*s,y1=7*s,r=2.8,t=disc(14,w=>[a+Math.cos(w)*r,0,r+Math.sin(w)*r]);
t.forEach((p,i)=>{const q=t[(i+1)%14],l=[[p[0],y0,p[2]],[q[0],y0,q[2]],[q[0],y1,q[2]],[p[0],y1,p[2]]];face(s>0?l.reverse():l,TYRE,1)});
const cap=(R,col,f)=>{const l=disc(12,w=>[a+Math.cos(w)*R,y1,r+Math.sin(w)*R]);face(s>0?l.reverse():l,col,1,f)};cap(r,TYRE,.1);cap(1.45,[196,190,184],.1);
const w=-(o.spin||0),d=[[.5,.3],[.5,-.3],[-.5,-.3],[-.5,.3]].map(([i,j])=>{const u=i*2.4,v=j*1.1;return[a+u*Math.cos(w)-v*Math.sin(w),y1,r+u*Math.sin(w)+v*Math.cos(w)]});face(s>0?d.reverse():d,TYRE,1,.1)};
const spare=()=>{const r=2.5,X=-11.5,b=-1.6,z=6.6,t=disc(14,w=>[b+Math.cos(w)*r,z+Math.sin(w)*r]);
t.forEach((p,i)=>{const q=t[(i+1)%14];face([[X,p[0],p[1]],[X,q[0],q[1]],[-10,q[0],q[1]],[-10,p[0],p[1]]],TYRE)});
face(disc(12,w=>[-10,b+Math.cos(w)*r,z+Math.sin(w)*r]),TYRE);
for(const[R,c]of[[r,TYRE],[1.2,[150,146,142]]])face(disc(12,w=>[X,b+Math.cos(w)*R,z+Math.sin(w)*R]).reverse(),c,0,.1)};
const cab=()=>{CAB.forEach(p=>face(p,RED));PANES.forEach((p,i)=>face(p,GLASS,0,i?.06:.16))};
// the open bed carries the saved cards
const bed=()=>{
const z=6.25,lip=[[-1,-4.6],[-1,4.6],[-8.7,4.6],[-8.7,-4.6]],low=3.9;
const rim=lip.map(p=>flat(world([...p,z])));g.save();path(rim);g.clip();g.fillStyle='rgb(128,24,22)';g.fill();
face(lip.map(p=>[...p,low]),RED,0,-.22);g.restore();
const n=Math.min(6,o.load||0);
if(n){const h=low+n*1.05,c=[[-1.9,-3.7],[-1.9,3.7],[-7.9,3.7],[-7.9,-3.7]];
for(let i=0;i<4;i++){const a=c[i],b=c[(i+1)%4];for(let j=0;j<n;j++){const s=low+j*1.05;face([[...b,s],[...a,s],[...a,s+1.05],[...b,s+1.05]].reverse(),j%2?[222,200,168]:PAPER)}}
face(c.map(p=>[...p,h]),PAPER);face([[-5,-3.7],[-5,3.7],[-7.9,3.7],[-7.9,-3.7]].map(p=>[...p,h]),[226,208,180])}
const o2=[[-.4,-5.7],[-.4,5.7],[-9.8,5.7],[-9.8,-5.7]];
for(let i=0;i<4;i++){const j=(i+1)%4,q=[o2[i],o2[j],lip[j],lip[i]].map(p=>[...p,z]),m=world([(lip[i][0]+lip[j][0])/2+4.85,(lip[i][1]+lip[j][1])/2,0],1);if(m[1]<.5)face(q,RED)}
};
wheel(6,-near);wheel(-6.2,-near);
if(S<=0)spare();
BODY.forEach(p=>face(p,RED));
wheel(6,near);wheel(-6.2,near);
(front?NOSE:REAR).forEach(([p,c])=>face(p,c,0,.2));
if(front){bed();cab()}else{cab();bed()}
if(S>0)spare();
};
// the road crosses the page above every day, and the pickup follows the scroll along it
const roads=[];
let cargo=0,air=0;
const Road=v=>{
const box=v.querySelector('.road'),cv=box.querySelector('canvas'),g=cv.getContext('2d'),bar=()=>v.querySelector('.strip')?.offsetHeight||0;
let seg=[],end=0,kf=[],ks=[],yv=[],k=2,R=60,s=0,u=0,dir=1,back=0,swing=0,roll=0,pitch=0,spin=0,raf=0,last=0,was=null,vm=1500;
const add=o=>{o.at=end;end+=o.len;seg.push(o)};
const line=(x,y,X,Y)=>{const len=Math.hypot(X-x,Y-y);if(len>.01)add({x,y,dx:(X-x)/len,dy:(Y-y)/len,len,to:[X,Y]})};
const bend=(cx,cy,r,a,d)=>add({cx,cy,r,a,d,len:r*Math.PI/2,to:[cx+r*Math.cos(a+d*Math.PI/2),cy+r*Math.sin(a+d*Math.PI/2)]});
const spot=q=>{let lo=0,hi=seg.length-1;while(lo<hi){const m=lo+hi+1>>1;seg[m].at<=q?lo=m:hi=m-1}const o=seg[lo],t=q-o.at;if(!o.r)return{x:o.x+o.dx*t,y:o.y+o.dy*t,h:Math.atan2(-o.dy,o.dx),c:0};const a=o.a+o.d*t/o.r,S=Math.sin(a),C=Math.cos(a);return{x:o.cx+o.r*C,y:o.cy+o.r*S,h:Math.atan2(-o.d*C,-o.d*S),c:o.d/o.r}};
const mix=(x,X)=>{let i=1;while(i<X.length-1&&X[i]<x)i++;return ks[i-1]+(ks[i]-ks[i-1])*Math.min(1,Math.max(0,(x-X[i-1])/(X[i]-X[i-1]||1)))};
// where the pickup should be: near the middle of the screen, and at both ends of the road at the ends of the page
const eye=()=>{
const t=v.scrollTop,vh=v.clientHeight,m=Math.max(0,v.scrollHeight-vh),b=bar(),n=kf.length,o=b+.4*(vh-b)-box.offsetTop;
const a=kf[0]+(kf[1]-kf[0])*.3,z=kf[n-2]+(kf[n-1]-kf[n-2])*.55,p=a-o,q=z-m-o,i=Math.max(300,1.5*Math.abs(p)),j=Math.max(300,1.5*Math.abs(q));
return m<i+j?a+(z-a)*(m?t/m:0):t+o+p*Math.max(0,1-t/i)+q*Math.max(0,1-(m-t)/j);
};
const aim=()=>{const e=eye();if(!calm)return mix(e,kf);let i=0;while(yv[i*2+3]<=e&&i*2+4<ks.length)i++;return(ks[i*2]+ks[i*2+1])/2};
const plot=()=>{
const W=box.clientWidth,cs=getComputedStyle(box),w=parseFloat(cs.getPropertyValue('--w')),lane=parseFloat(cs.getPropertyValue('--lane')),P=parseFloat(getComputedStyle(box.querySelector('.legs')).paddingLeft);
if(!W)return;
const gap=was==null?null:s-was,ys=$$('.cross',box).map(c=>(c.offsetTop+c.offsetHeight/2)/TILT),n=ys.length,in0=P+lane/2-Math.min(P,16)/2,A=[],B=[],big=Math.min(62,w*1.25);
seg=[];end=0;kf=[];ks=[];yv=[];
cv.hidden=n<2;
if(n<2){$$('.way path',box).forEach(p=>p.setAttribute('d',''));return}
let x=-70;
ys.forEach((y,i)=>{const d=i%2?-1:1,X=d>0?W-in0:in0;A[i]=i?seg.at(-1).at:0;
if(i==n-1)line(x,y,d>0?W+80:-80,y);
else{const r=Math.min(big,(ys[i+1]-y)/2-1);line(x,y,X-d*r,y);bend(X-d*r,y+r,r,-Math.PI/2,d);B[i]=end;line(X,y+r,X,ys[i+1]-r);bend(X-d*r,ys[i+1]-r,r,d>0?0:Math.PI,d);x=X-d*r}
B[i]??=end});
const lim=v.clientHeight*.26,pre=[],post=[];
for(let i=0;i<n-1;i++){const D=(ys[i+1]-ys[i])*TILT,a=(B[i]-A[i])/2,b=(B[i+1]-A[i+1])/2;post[i]=Math.min(lim,D*a/(a+b+D));pre[i+1]=Math.min(lim,D*b/(a+b+D))}
pre[0]=post[0]*.6;post[n-1]=pre[n-1];
ys.forEach((y,i)=>{y*=TILT;kf.push(y-pre[i],y+post[i]);yv.push(y-1,y);ks.push(A[i],B[i])});
const p='M-70 '+ys[0]+seg.map(o=>(o.r?`A${o.r} ${o.r} 0 0 ${o.d>0?1:0} `:'L')+o.to.map(q=>q.toFixed(1)).join(' ')).join('');
$$('.way path',box).forEach(e=>e.setAttribute('d',p));
k=w/14.6;R=Math.ceil(k*38);vm=W*2.1+800;
const D=Math.min(3,devicePixelRatio||1);cv.width=cv.height=Math.round(2*R*D);cv.style.width=cv.style.height=2*R+'px';
was=aim();s=gap==null?(calm?was:0):Math.max(0,was+(Math.abs(gap)<W*1.5?gap:0));u=gap==null?u:0;
draw();go();
};
const draw=()=>{
if(!seg.length)return;
const p=spot(s),D=cv.width/2/R;
g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,2*R,2*R);
drawCar(g,R,R,k,p.h+swing,{roll,pitch,spin,load:cargo,night:getComputedStyle(cv).color=='rgb(255, 255, 255)'});
cv.style.transform=`translate(${(p.x-R).toFixed(2)}px,${(p.y*TILT-R).toFixed(2)}px)`;
};
const run=t=>{
raf=0;if(v.hidden||!seg.length)return;
const dt=Math.min(.034,Math.max(.004,(t-last)/1000));last=t;
const T=was=aim(),y=v.scrollTop-box.offsetTop,lo=mix(y+bar()-46,yv),hi=mix(y+v.clientHeight+56,yv);
if(calm){if(s!=T){s=T;draw()}return}
// left behind by a very fast scroll: wait at the edge of the screen, then drive back into view
if(s<lo){s=lo;u=Math.max(u,0)}if(s>hi){s=hi;u=Math.min(u,0)}
const acc=72*(T-s)-17*u;u=Math.max(-vm,Math.min(vm,u+acc*dt));s=Math.max(0,Math.min(end-1,s+u*dt));
if(u*dir<-40){back+=Math.abs(u)*dt;if(back>30){dir=-dir;back=0}}else back=0;
const turnTo=dir<0?Math.PI:0,e=r=>1-Math.exp(-r*dt),c=spot(s).c;
swing+=(turnTo-swing)*e(10);
roll+=(Math.max(-.1,Math.min(.1,-c*u*u*dir*1.3e-6))-roll)*e(9);
pitch+=(Math.max(-.07,Math.min(.07,acc*dir*2.6e-6))-pitch)*e(9);
spin+=u*dir*dt/(2.8*k);
draw();
if(Math.abs(T-s)>.3||Math.abs(u)>2||Math.abs(turnTo-swing)>.01||Math.abs(roll)+Math.abs(pitch)>.003)raf=requestAnimationFrame(run);
};
const go=()=>{if(!raf&&!v.hidden){last=performance.now();raf=requestAnimationFrame(run)}};
v.addEventListener('scroll',go,{passive:true});
const me={v,plot,draw,go,eye:()=>kf.length?eye():0,hop(){pitch=-.07;draw();go()},where(){const r=cv.getBoundingClientRect();return{x:r.x+R-17,y:r.y+R-24}}};
roads.push(me);return me;
};
// a saved card flies into the bed of the pickup
const fly=b=>{
const r=roads.find(r=>!r.v.hidden);
if(calm||!r||!b?.animate)return;
const a=b.getBoundingClientRect(),c=r.where(),d=document.body.appendChild(Object.assign(document.createElement('i'),{className:'fly'}));
air++;
d.animate([{transform:`translate(${a.x+8}px,${a.y}px)`},{transform:`translate(${(a.x+c.x)/2}px,${Math.min(a.y,c.y)-60}px) rotate(190deg) scale(1.15)`},{transform:`translate(${c.x}px,${c.y}px) rotate(360deg) scale(.35)`}],{duration:640,easing:'ease-in-out'}).onfinish=()=>{d.remove();air--;cargo=Math.min(6,ahead().length);r.hop()};
};

// events
const F=['you','fits','picks','nopaid','online','nofull'];
let f={line:'all'},q='',from=null,past=false,seen=0,wideNow=false,cur='',lock=0,tick=0,cols=1,stops=[];
try{const s=JSON.parse(localStorage.getItem('nyc-ai-events'));if(s){f.line=one(s.line,['all','a','b','ab'])||'all';f.hack=one(s.hack,Object.keys(HK));f.pres=one(s.pres,Object.keys(SG));for(const k of F)f[k]=!!s[k]}}catch(_){}
const view=$('v-events'),strip=$('strip'),track=$('track'),way=Road(view),way2=Road($('v-conferences'));
const colsOf=v=>{const b=v.querySelector('.road'),w=b.clientWidth-2*parseFloat(getComputedStyle(b.querySelector('.legs')).paddingLeft)-parseFloat(getComputedStyle(b).getPropertyValue('--lane'));return w>=880?3:w>=540?2:1};
// days with few events share a row of cards, so no row is nearly empty
const pack=(days,n)=>{
const out=[];let run=[];
const cut=()=>{const m=run.length,best=[0],from=[];for(let j=1;j<=m;j++){best[j]=1/0;for(let i=j-1;i>=0;i--){const c=run.slice(i,j).reduce((a,d)=>a+d[1].length,0),h=(n-c%n)%n,p=best[i]+4+h*h*3+Math.max(0,c-n*2)*6;if(p<best[j]){best[j]=p;from[j]=i}}}const l=[];for(let j=m;j;j=from[j])l.unshift(run.slice(from[j],j));out.push(...l);run=[]};
for(const d of days){if(run.length&&(run[0][0].slice(0,4)!=d[0].slice(0,4)||d[1].length>=n))cut();if(d[1].length>=n)out.push([d]);else run.push(d)}
if(run.length)cut();return out;
};
const leg=(i,h,note,cards,extra='')=>`<section class="leg ${i%2?'l':'r'}"><div class="cross"></div>${extra}<header class="tab"><h2>${h}</h2><p>${note}</p></header><div class="deck">${cards}</div></section>`;
// the events on show: the search, the filters and a community's list, with or without the past ones
const listed=(old,words)=>ev.filter(e=>(old||e.e>=now)&&matches(e,f,words)&&!(f.fits&&using()&&!fits(e))&&!(f.you&&me()&&!e.you)&&(!from||from.ids.includes(e.id)));
const filtersOn=words=>f.line!='all'||f.hack||f.pres||F.some(k=>f[k]&&(k=='fits'?using():k=='you'?!!me():true))||words.length||from;
const drawEvents=()=>{
if(view.hidden){cols=0;return}
const words=wordsOf(q),gone=ev.filter(e=>e.e<now).length,left=ev.filter(e=>e.e>=now);
const show=listed(past,words);seen=show.length;
const of=d=>{const l=show.filter(e=>at(e)==d);return d=='0'?l.sort((a,b)=>a.e<b.e?-1:1):l},days=[...new Set(show.map(at))].sort(),dated=days.filter(d=>d!='0').map(d=>[d,of(d)]),what=f.hack?'hackathon':'event',on=filtersOn(words);
const old=f.hack=='big'?show.filter(e=>/^prizes not/i.test(e.z)).length:0;
const put=(e,o)=>card(e,{...o,over:words.length>0&&!words.every(w=>e.fx.includes(w))});
cols=colsOf(view);view.style.setProperty('--n',cols);
$$('.chips button').forEach(b=>{const{line:l,h,p}=b.dataset;b.setAttribute('aria-pressed',h?h=='all'?!!f.hack:h==f.hack:p?p=='all'?!!f.pres:p==f.pres:l?l==f.line&&!(l=='all'&&(f.hack||f.pres)):!!f[b.dataset.f])});
$('hk').hidden=!f.hack;$('pk').hidden=!f.pres;
$('q').placeholder=`Search ${left.length} events`;
const free=using()?dated.filter(([d])=>!dayBusy(d).length).length:0,can=left.filter(e=>e.ask);
$('count').innerHTML=on?`${many(show.length,what)}${HT[f.hack]||''}${f.pres?HT[f.hack]?SGT[f.pres].replace(' with ',' and '):SGT[f.pres]:''}${f.you&&me()?` ${show.length==1?'fits':'fit'} your resume`:''}${from?' from '+esc(from.n):''}.${old?` ${old} ${old==1?'shows':'show'} the prizes from last time.`:''} <button class="plain" id="clear">Clear</button>`:using()?`You are free on ${free} of these ${dated.length} days, and ${can.filter(fits).length} of ${can.length} events fit.`:'Press a card to turn it over.';
// the index tabs
let mo='',yr=now.slice(0,4);
track.innerHTML=days.map(d=>{const es=of(d),live=d=='0',m=live?'':fmt(d,{month:'short'}),y=d.slice(0,4),w=using()&&!live?fitWord(d,es):['',''];let h='';if(!live&&y!=yr){h+=`<span class="mo yr">${yr=y}</span>`}if(m!=mo){h+=`<span class="mo">${m}</span>`;mo=m}
return h+`<button class="st" data-d="${d}" aria-label="${live?'Open now':fmt(d,{weekday:'long',month:'long',day:'numeric'})}, ${many(es.length,'event')}${w[0]?', '+w[0].toLowerCase():''}">${live?'<span>Open</span><b>Now</b>':`<span>${fmt(d,{weekday:'short'})}</span><b>${+d.slice(8)}</b>`}${w[0]?`<em class="${w[1]}">${w[0]}</em>`:''}<i class="sp" style="${mixOf(es)}"></i></button>`}).join('');
strip.hidden=!days.length;
const ms=[...new Set(dated.map(([d])=>d.slice(0,7)))];
$('mon').innerHTML=ms.map(m=>{const l=dated.filter(([d])=>d.startsWith(m));return`<option value="${l[0][0]}">${fmt(l[0][0],{month:'long',year:'numeric'})} (${l.reduce((a,x)=>a+x[1].length,0)})</option>`}).join('');
// the cards
const o=of('0');
$('open').innerHTML=o.length?`<details class="open" data-d="0"${on||wideNow?' open':''}><summary><h2>Open now</h2><span>${many(o.length,what)} you can still join${o.every(e=>e.w=='Online')?' from home':''}</span></summary><div class="deck">${o.map(e=>put(e)).join('')}</div></details>`:'';
let year=now.slice(0,4);
$('rows').innerHTML=pack(dated,cols).map((g,i)=>{
const a=g[0][0],z=g.at(-1)[0],n=g.reduce((s,d)=>s+d[1].length,0),y=a.slice(0,4);let x='';
if(y!=year){const l=show.filter(e=>e.s.slice(0,4)==y),c=l.filter(e=>e.conf).length;year=y;x=`<div class="year"><b>${y}</b><p>${many(l.length-c,what)}${c?` and ${many(c,'conference')}`:''} so far. New ones come every week.</p></div>`}
return leg(i,g.length==1?day(a):a.slice(0,7)==z.slice(0,7)?`${md(a)} to ${+z.slice(8)}`:`${md(a)} to ${md(z)}`,using()?g.length==1?`<span class="${dayBusy(a).length?'':'go'}">${esc(busyText(a))}</span>`:(l=>l?`You are free on ${l==g.length?l==2?'both days':'all '+l+' days':`${l} of ${g.length} days`}`:'You are busy on all of them')(g.filter(d=>!dayBusy(d[0]).length).length):many(n,'event'),g.flatMap(([d,l])=>l.map((e,j)=>put(e,{date:g.length>1,d:j?'':d}))).join(''),x)}).join('')
+(dated.length?`<div class="end"><div class="cross"></div><p>${on?'The road ends here for what you chose.':'That is the last date posted so far. Most hosts post a date only a few weeks ahead, and the Communities tab shows where new ones appear.'}</p></div>`:o.length?'':`<div class="blank"><p>${gone==ev.length?'Every event on this list has passed. The Communities tab shows where to find new ones.':'No events match.'}</p>${on?'<button id="clear2">Clear search and filters</button>':''}</div>`);
$('past').hidden=!gone||past;$('past').textContent=`Show ${many(gone,'past event')}`;
cur='';paint();measure();spy();
};
const paint=()=>{
$$('.save').forEach(b=>{const on=has(b.dataset.id);b.setAttribute('aria-pressed',on);b.lastChild.textContent=on?'Saved':'Save'});
const d=new Set(items().map(at));$$('.st',track).forEach(b=>b.classList.toggle('mine',d.has(b.dataset.d)));
const n=ahead().length;$('badge').textContent=n;$('badge').hidden=!n;
if(!air){cargo=Math.min(6,n);roads.forEach(r=>r.draw())}
};
// the place of every day on the page
const measure=()=>{
const b=view.querySelector('.road').offsetTop;way.plot();
stops=$$('[data-d]',view).filter(c=>!c.classList.contains('st')).map(c=>{const l=c.closest('.leg'),first=l&&c==l.querySelector('.card');return{d:c.dataset.d,c,y:l?b+(first?l.querySelector('.cross').offsetTop:c.offsetTop-10):c.offsetTop,to:l?b+(first?(l.querySelector('.year')||l.querySelector('.tab')).offsetTop:c.offsetTop)-12:0}});
};
const set=o=>{f={...f,...o};try{localStorage.setItem('nyc-ai-events',JSON.stringify(f))}catch(_){}drawEvents()};
const clear=()=>{q=$('q').value='';from=null;set({line:'all',hack:'',pres:'',...Object.fromEntries(F.map(k=>[k,false]))});view.scrollTop=0};
const mark=d=>{if(d==cur)return;cur=d;let b;$$('.st',track).forEach(x=>{if(x.dataset.d==d){x.setAttribute('aria-current','date');b=x}else x.removeAttribute('aria-current')});
const m=d=='0'?$('mon').options[0]?.value||now:d;$('mname').textContent=fmt(m,{month:'short'});const p=[...$('mon').options].find(o=>o.value.slice(0,7)==m.slice(0,7));if(p)p.selected=true;
if(b)track.scrollTo({left:b.offsetLeft-(track.clientWidth-b.offsetWidth)/2,behavior:calm?'auto':'smooth'})};
const spy=()=>{tick=0;if(Date.now()<lock||view.hidden||!stops.length)return;const y=view.querySelector('.road').offsetTop+way.eye()+4;let d=stops[0];for(const s of stops)if(s.y<=y&&s.y>d.y&&(s.d!='0'))d=s;if(d.d=='0'&&stops[1]&&(!d.c.open||view.scrollTop>d.c.offsetHeight))d=stops[1];mark(d.d)};
view.addEventListener('scroll',()=>{if(!tick)tick=requestAnimationFrame(spy)},{passive:true});
for(const t of['scrollend','wheel','touchmove'])view.addEventListener(t,()=>{lock=0},{passive:true});
const jump=d=>{
const s=stops.find(s=>s.d==d);if(!s)return;
lock=Date.now()+(calm?100:3000);mark(d);
if(d=='0'&&!s.c.open){s.c.open=wideNow=true}
view.scrollTo({top:d=='0'?s.c.offsetTop-strip.offsetHeight-12:s.to-strip.offsetHeight,behavior:calm?'auto':'smooth'});
if(d!='0'){s.c.classList.remove('hit');void s.c.offsetWidth;s.c.classList.add('hit')}
};
track.onclick=x=>{const b=x.target.closest('.st');if(b)jump(b.dataset.d)};
$('mon').onchange=()=>jump($('mon').value);
$('q').oninput=()=>{q=$('q').value;side.clear();drawEvents()};
$('past').onclick=()=>{past=true;drawEvents();view.scrollTop=0};
$('all').onclick=()=>{all=!all;side.clear();$('all').textContent=all?'Turn all back':'Turn all over';$('all').setAttribute('aria-pressed',all);const h=innerHeight;$$('.card',view).forEach((c,i)=>{const r=c.getBoundingClientRect();if(r.bottom>0&&r.top<h)setTimeout(()=>turn(c,all),calm?0:(i%12)*35);else{c.classList.toggle('over',all);c.querySelector('.turn').setAttribute('aria-pressed',all)}})};
view.addEventListener('click',x=>{const m=x.target.closest('summary');if(m)wideNow=!m.parentNode.open;const b=press(x);if(!b)return;const{line:l,h,p}=b.dataset;if(l)set(l=='all'?{line:l,hack:'',pres:''}:{line:l});else if(h)set({hack:h=='all'?f.hack?'':h:f.hack==h?'all':h});else if(p)set({pres:p=='all'?f.pres?'':p:f.pres==p?'all':p});else if(b.dataset.f)set({[b.dataset.f]:!f[b.dataset.f]});else if(/^clear/.test(b.id))clear()});
let wide0=0;
const ro=new ResizeObserver(()=>{if(view.hidden)return;if(colsOf(view)!=cols)drawEvents();else measure()});
ro.observe(view.querySelector('.road'));ro.observe($('open'));
const ro2=new ResizeObserver(()=>{if($('v-conferences').hidden)return;if(colsOf($('v-conferences'))!=wide0)drawConf();else way2.plot()});
ro2.observe($('v-conferences').querySelector('.road'));
const lamp=()=>{roads.forEach(r=>r.draw());dcar()};
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',lamp);
const theme=new MutationObserver(lamp);theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

// my plan is a Leitner box: a card moves one part on with every step
const cal=i=>{const due=/^until/i.test(i.k),whole=loose(i)||/^all day/i.test(i.k),z=x=>x.replace(/[-:]/g,''),last=Date.parse(i.e+':00Z')-144e5,iso=n=>z(new Date(n).toISOString().slice(0,10));return'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent((due?'Deadline: ':'')+i.n)+'&dates='+(whole?(due?iso(last):z(ymd(i.s)))+'/'+iso(last+864e5):z(i.s)+'00/'+z(i.e)+'00')+'&ctz=America/New_York&location='+encodeURIComponent(i.w)+'&details='+encodeURIComponent(i.u)};
const yearOf=s=>s.slice(0,4)==now.slice(0,4)?'':', '+s.slice(0,4);
const when=i=>{if(undated(i))return'2027, no date yet';const k=i.k.replace(/^(All|Two|Three|Four|Until)/,s=>s.toLowerCase());return k&&at(i)=='0'?k:`${day(i.s)}${yearOf(i.s)}, ${k||span(i.s,i.e)}`};
const CMP={a:'Ahead',s:'Same',b:'Behind'},paidNo=i=>parseFloat(String(i.paid).replace(/[^\d.]/g,''))||0;
const shut=new Set(),wide=new Set();
const bin=i=>i.go=='n'?0:i.go=='y'?i.ok?4:3:i.r?2:1;
const STEP=[['Saved','Press Save on an event, and its card comes here.'],['Signed up','Sign up on the event’s own page, then tick “I signed up”. The card moves here.'],['Went','After the event, answer “Did you go?”. The card moves here.'],['In touch','Write to the person you met, then tick it. The card has done its job.']];
const seg=(i,k,o)=>`<div class="seg">${Object.entries(o).map(([v,t])=>`<button id="${k}${v}-${i.id}" data-set="${k}" data-v="${v}" data-of="${i.id}" aria-pressed="${i[k]==v}">${t}</button>`).join('')}</div>`;
const form=i=>`<details class="log" data-of="${i.id}"${(i.go||i.e>=now?wide.has(i.id):!shut.has(i.id))?' open':''}><summary id="sum-${i.id}">${i.go=='y'?'How it was'+(i.cmp?`: ${CMP[i.cmp].toLowerCase()}`:''):'How was it?'}</summary><div class="form"><fieldset><legend>Did you go?</legend>${seg(i,'go',{y:'Yes',n:'No'})}</fieldset>${i.go=='y'?`<fieldset><legend>Next to the people there, you are</legend>${seg(i,'cmp',CMP)}</fieldset>
<label>What did you see?<textarea id="saw-${i.id}" data-k="saw" data-of="${i.id}" rows="2">${esc(i.saw)}</textarea></label>
<label>Who did you meet?<input id="met-${i.id}" data-k="met" data-of="${i.id}" value="${esc(i.met)}" autocomplete="off"></label>
<label>Follow up by<input id="by-${i.id}" data-k="by" data-of="${i.id}" type="date" value="${i.by}"></label>
<label>What did you pay?<input id="paid-${i.id}" data-k="paid" data-of="${i.id}" inputmode="decimal" value="${esc(i.paid)}" placeholder="$0" autocomplete="off"></label>`:''}</div></details>`;
const reach=i=>i.go=='y'&&i.met?`<label class="chk"><input type="checkbox" id="ok-${i.id}" data-c="ok" data-of="${i.id}"${i.ok?' checked':''}><span>I followed up with ${esc(i.met)}${i.by&&!i.ok?`, by ${day(i.by)}`:''}</span></label>`:'';
const pc=(i,up)=>{const b=bin(i),due=i.e<now,c=b<3&&!due?clash(i,up):[],e=by[i.id],rm=`<button class="plain" data-rm="${i.id}" aria-label="Remove ${esc(i.n)}">Remove</button>`;
return`<article class="pc" data-card="${i.id}" data-b="${b}"><p class="w">${!due&&i.s<=now&&!loose(i)?'On now: ':''}${when(i)}</p><h3><a href="${esc(i.u)}">${esc(i.n)}</a></h3><p class="soft">${esc(i.w)}</p>${b<3&&!due?`<p><b>${esc(i.p)}</b>. ${esc(i.g)}.${e?.z?` ${win(e.z).trim()}.`:''}${e?.pv?` ${esc(e.pv.how)}.`:''}</p>${c.length?`<p class="warn">Same time as ${c.map(x=>esc(x.n)).join(' and ')}</p>`:''}${e?calNote(e):''}
<div class="acts"><label class="chk"><input type="checkbox" id="r-${i.id}" data-c="r" data-of="${i.id}"${i.r?' checked':''}>I signed up</label>${i.r?'':`<a class="btn full" href="${esc(i.u)}">Sign up on its page</a>`}${undated(i)||/until/i.test(i.k)?'':`<button class="plain" data-see="${ymd(i.s)<ymd(now)?ymd(now):ymd(i.s)}">See the day</button>`}${e?.got||undated(i)?'':gl(i)}${rm}</div>${i.s<=now?form(i):''}`:form(i)+`<div class="fol">${reach(i)}</div><div class="acts">${rm}</div>`}</article>`};
let stale=false;
const drawPlan=()=>{
const was=document.activeElement?.id,list=items(),up=list.filter(i=>i.e>=now),went=list.filter(i=>i.go=='y'),nx=up.find(i=>!loose(i))||up[0],seen=new Map($$('.pc',$('box')).map(c=>[c.dataset.card,[c.getBoundingClientRect(),c.dataset.b]]));
const lo=[0,0,0];up.forEach(i=>{const c=by[i.id]?by[i.id].c:cost(i.p);if(c){lo[0]+=c[0];lo[1]+=c[1]}else lo[2]++});
const n=k=>went.filter(i=>i.cmp==k).length,paid=went.reduce((a,i)=>a+paidNo(i),0);
$('sum').innerHTML=`<p>${nx?`${nx.s<=now?'On now':'Next'}: <b>${esc(nx.n)}</b>, ${when(nx)}. Tickets for the ${many(up.length,'card')} ahead: ${usd(lo[0])}${lo[1]>lo[0]?' to '+usd(lo[1]):''}${lo[2]?`, and ${lo[2]} ${lo[2]==1?'shows':'show'} no price`:''}.`:'Your box is empty ahead. Save is only a reminder. You sign up on the event’s own page.'}${went.length?` You went to ${many(went.length,'event')} and paid ${usd(paid)}: ahead ${n('a')}, same ${n('s')}, behind ${n('b')}.`:''}</p><div>${up.length?'<button id="cp">Copy my plan</button>':''}${went.length?'<button id="cl">Copy my log</button>':''}${list.length?'<button id="cx">Remove all</button>':''}</div>`;
$('box').innerHTML=STEP.map(([t,h],j)=>{const l=list.filter(i=>bin(i)==j+1);if(j>1)l.reverse();return`<section class="bin"><header><h2>${t}</h2><b aria-label="${many(l.length,'card')}">${l.length}</b></header>${l.map(i=>pc(i,up)).join('')||`<p class="hint">${h}</p>`}</section>`}).join('');
const no=list.filter(i=>!bin(i)),mm=me(),tips=ev.filter(e=>(mm?e.you:e.top)&&e.e>=now&&!has(e.id)&&fits(e)).sort((a,b)=>mm?b.fit-a.fit:0).slice(0,3);
$('mine').innerHTML=mineCard();
$('after').innerHTML=(no.length?`<details class="no"><summary>${many(no.length,'event')} you did not go to</summary><ul>${no.map(i=>`<li>${esc(i.n)}, ${day(i.s)} <button class="plain" data-set="go" data-v="n" data-of="${i.id}">Put it back</button></li>`).join('')}</ul></details>`:'')
+((mm||up.length<3)&&tips.length?`<h2 class="sub">${mm?'Best for you':up.length?'More top picks':'Start with a top pick'}</h2><div class="deck">${tips.map(e=>card(e,{date:1})).join('')}</div>`:'');
const w=$('v-plan').clientWidth;$('after').style.setProperty('--n',w>=960?3:w>=620?2:1);
paint();where();if(was)$(was)?.focus({preventScroll:true});
if(!calm)$$('.pc',$('box')).forEach(c=>{const o=seen.get(c.dataset.card);if(!o)return;const b=c.getBoundingClientRect(),x=o[0].x-b.x,y=o[0].y-b.y,far=o[1]!=c.dataset.b;if(Math.abs(x)+Math.abs(y)<4)return;c.style.position='relative';c.style.zIndex=far?3:1;c.animate([{transform:`translate(${x}px,${y}px)`},...(far?[{transform:`translate(${x/2}px,${y/2-26}px) rotate(-3deg) scale(1.04)`}]:[]),{transform:'none'}],{duration:far?520:300,easing:'ease-in-out'}).onfinish=()=>{c.style.position=c.style.zIndex=''}});
};
const fresh=()=>{paint();if(tab=='plan')drawPlan();if(tab=='calendar')drawMonth()};
const pv=$('v-plan');
pv.addEventListener('click',x=>{const b=press(x);if(!b)return;const d=b.dataset;
if(d.rm)toggle(d.rm);
else if(d.cv)openMe();
else if(d.say)copy(me().say||hello(me()),'Copied.');
else if(d.set){const v=plan[d.of]?.[d.set]==d.v?'':d.v;wide.add(d.of);change(d.of,{[d.set]:v});drawPlan();if(d.set=='go'&&v=='y')toast('The card moved to Went.');if(d.set=='go'&&v=='n')toast('Moved out of the box.','Undo',()=>{change(d.of,{go:''});drawPlan()})}
else if(b.id=='cx'){const c=clearCheck();if(c.ok)askBox('Remove all saved events?',`This takes ${many(c.total,'event')} off My plan${c.with_notes?`, with your notes on ${c.with_notes} of them`:''}. It cannot be undone.`,[['Remove all','full',()=>{const r=clearAll(c.version);toast(r.ok?`Removed ${many(r.removed,'event')} from My plan.`:'My plan changed. Nothing was removed.')}],['Keep them','']])}
else if(b.id=='cp')copy(ahead().map(i=>`${when(i)}: ${i.n}\n${i.w}. ${i.p}. ${i.g}.\n${i.u}`).join('\n\n'),'Copied. Paste it in a message to a friend.');
else if(b.id=='cl'){const c=v=>String(v||'').replace(/\|/g,'/').replace(/\s*\n\s*/g,' ');copy('| Date | Event | Paid | What I saw | Ahead, same or behind? | Who I met | Follow up by |\n|---|---|---|---|---|---|---|\n'+items().filter(i=>i.go=='y').reverse().map(i=>`| ${ymd(i.s)} | ${c(i.n)} | ${i.paid?usd(paidNo(i)).replace('$','\\$'):''} | ${c(i.saw)} | ${CMP[i.cmp]||''} | ${c(i.met)} | ${i.by} |`).join('\n'),'Copied as a table. Paste it in your notes.')}});
pv.addEventListener('change',x=>{const{c,of,k}=x.target.dataset;if(c&&plan[of]){const v=x.target.checked?1:0;change(of,{[c]:v});drawPlan();if(v)toast(c=='ok'?'Done. The card moved to In touch.':'The card moved to Signed up.','Undo',()=>{change(of,{[c]:0});drawPlan()})}else if((k=='met'||k=='by')&&plan[of]){const b=x.target.closest('.pc')?.querySelector('.fol');if(b)b.innerHTML=reach({...plan[of],id:of})}});
pv.addEventListener('input',x=>{const{k,of}=x.target.dataset;if(k&&plan[of])change(of,{[k]:x.target.value})});
pv.addEventListener('toggle',x=>{const o=x.target.dataset?.of;if(!o)return;x.target.open?(wide.add(o),shut.delete(o)):(wide.delete(o),shut.add(o))},true);
pv.addEventListener('focusout',x=>{if(stale&&x.target.dataset.k)setTimeout(()=>{if(!document.activeElement?.dataset?.k){stale=false;drawPlan()}},200)});

// communities and conferences
const pages=l=>l.map(([t,u])=>`<a href="${esc(u)}">${esc(t)}</a>`).join('');
const drawMore=()=>{
const R=hosts(now);
for(const g of[0,1])$('co'+g).innerHTML=R.filter(c=>c.g==g&&c.e.length).map(c=>`<article class="who${g?' b':''}"><div><h3>${esc(c.n)}</h3>${c.t?`<p>${esc(c.t)}</p>`:''}<p class="pages">${pages(c.l)}</p></div><div class="low"><p>Next: ${day(c.e[0].s<now?now:c.e[0].s)}, ${esc(c.e[0].n)}</p><button data-co="${c.i}">See ${many(c.e.length,'event')}</button></div></article>`).join('')||'<p>None on this list right now.</p>';
$('none').innerHTML=R.filter(c=>!c.e.length).map(c=>[c.n,c.l[0][1]]).concat(N).map(([n,u,t])=>`<li><a href="${esc(u)}">${esc(n)}</a>${t?', '+esc(t):''}</li>`).join('');
};
const drawConf=()=>{
const v=$('v-conferences'),l=conf.filter(c=>c.e>=now),m=c=>undated(c)?'2027-99':c.s.slice(0,7),ms=[...new Set(l.map(m))].sort();
if(!v.hidden)wide0=colsOf(v);
v.style.setProperty('--n',wide0||1);
const name=(k,y)=>k=='2027-99'?'no date yet':fmt(k+'-01',y?{month:'long',year:'numeric'}:{month:'long'});
$('conf').innerHTML=pack(ms.map(k=>[k,l.filter(c=>m(c)==k)]),wide0||1).map((g,i)=>{const a=g[0][0],z=g.at(-1)[0];return leg(i,g.length==1?a=='2027-99'?'2027, no date yet':name(a,1):z=='2027-99'?`${name(a,1)} and later`:`${name(a)} to ${name(z,1)}`,many(g.reduce((s,d)=>s+d[1].length,0),'conference'),g.flatMap(d=>d[1]).map(c=>card(c)).join(''))}).join('')+'<div class="end"><div class="cross"></div><p>More 2027 dates will come. Ticket prices often go up as the date gets closer.</p></div>';
paint();way2.plot();
};
$('v-conferences').addEventListener('click',press);
$('v-communities').addEventListener('click',x=>{const b=x.target.closest('[data-co]');if(!b)return;const c=C[b.dataset.co];clear();from={n:c[1],ids:ev.filter(e=>c[3].some(k=>e.u.includes(k))).map(e=>e.id)};pos.events=0;to('events');drawEvents()});

// tabs
// the Map tab: a cartoon New York the pickup drives through. Its code loads when the tab is first opened
let map=null,mapLoad=null;
const mapHooks={view:$('v-map'),calm,card,esc,has,truck:{BODY,CAB,PANES,NOSE,REAR,RED,GLASS,TYRE,PLATE,LAMP,TAIL,PAPER},
list:()=>listed(false,wordsOf(q)),all:()=>ev,filtered:()=>!!filtersOn(wordsOf(q)),when:e=>e.conf?dates(e):day(e.s),
clear:()=>clear(),to:t=>to(t),paint:()=>paint(),get cargo(){return cargo}};
const openMap=()=>{(mapLoad??=import('./city-tour.js').then(m=>{map=App.map=m.CityTour.start(mapHooks)})).then(()=>map.open()).catch(e=>{console.error(e);const n=$('mnote');n.hidden=false;n.textContent='The map could not start in this browser. The Events tab lists every event.'})};
roads.push({v:$('v-map'),draw:()=>map?.cargo(),hop:()=>{map?.cargo();map?.hop()},where:()=>map?map.where():{x:innerWidth/2,y:innerHeight/2}});
$('v-map').addEventListener('click',press);
const V=['events','map','calendar','plan','communities','conferences'],pos={};
let tab='';
const show=t=>{
if(t==tab)return;
const old=tab,v=$('v-'+t);
if(old)pos[old]=$('v-'+old).scrollTop;
for(const x of V)$('v-'+x).hidden=x!=t;
tab=t;v.hidden=false;
$$('.tabs a').forEach(a=>a.dataset.v==t?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
if(t=='plan')drawPlan();
if(t=='conferences')drawConf();
if(t=='calendar')drawMonth();
if(t=='map')openMap();
if(t=='events'){if(colsOf(view)!=cols)drawEvents();else measure()}
v.scrollTop=pos[t]||0;
if(t=='events'){cur='';spy();way.plot()}
if(old)v.querySelector('h1[tabindex]').focus({preventScroll:true});
};
const to=t=>{show(t);try{if(location.hash.slice(1)!=t)location.hash=t}catch(_){}};
const route=()=>{const h=location.hash.slice(1);show(V.includes(h)?h:'events')};
addEventListener('hashchange',route);
$$('a[data-v]').forEach(a=>a.onclick=x=>{x.preventDefault();if(tab==a.dataset.v)$('v-'+tab).scrollTo({top:0,behavior:calm?'auto':'smooth'});to(a.dataset.v)});
addEventListener('keydown',x=>{if(x.key=='/'&&tab=='events'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)&&!document.querySelector('dialog[open]')&&!x.ctrlKey&&!x.metaKey){x.preventDefault();$('q').focus()}});

// keep the plan in the viewer's own Claude account when this view allows it
let ref=null,acct=false,busy=false,again=false,timer;
const where=()=>{$('kept').textContent=acct?'Saved to your Claude account. Only you can see it.':stores?'Saved in this browser. Only you can see it.':'This browser does not keep your plan. Copy it before you close the page.'};
const later=()=>{if(ref){clearTimeout(timer);timer=setTimeout(push,900)}};
const push=async()=>{
if(!ref)return;
if(busy){again=true;return}
busy=true;again=false;
try{await ref.set({v:1,items:JSON.parse(JSON.stringify(plan))});acct=true}
catch(x){if(['unavailable','resource_exhausted'].includes(x?.code))timer=setTimeout(push,20000);else{ref=null;acct=false}}
busy=false;where();if(again)later();
};
const bring=o=>{const m=merge(plan,o);if(Object.keys(m).some(k=>m[k]!==plan[k])){plan=m;store();check();learn();drawCon();drawEvents();paint();if(tab=='calendar')drawMonth();if(tab=='plan'){if(document.activeElement?.dataset?.k)stale=true;else drawPlan()}}};
const account=async()=>{
if(!window.claude?.use)return;
const[db,user]=await Promise.all([claude.use('db'),claude.use('user')]),me=db&&user&&await user.id();
if(!me)return;
const r=db.doc('data/users/'+me+'/plan');
let off=false;
r.onSnapshot(s=>{
const got=(s.exists&&s.data().items)||{};bring(got);
if(off||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
ref=ref||r;if(s.exists)acct=true;
if(Object.keys(plan).some(k=>plan[k].t>(got[k]?.t||0)))later();
where();
},()=>{off=true;ref=null;acct=false;where()});
};
account().catch(()=>{});
addEventListener('storage',x=>{if(x.key==PK)bring(load())});
const link=async()=>{mcp=window.claude?.use?await claude.use('mcp'):null;if(mcp){drawCon();if(kept0)google()}};

// install as a desktop app, where the Claude desktop app offers it
const icon=()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),box=(x,y,w,h,r,s)=>{g.fillStyle=s;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};box(8,8,240,240,54,'#e5d6c1');g.save();g.beginPath();g.roundRect(8,8,240,240,54);g.clip();box(8,120,240,92,0,'#3a3633');for(let x=18;x<250;x+=44)box(x,163,24,6,0,'#f4ebdd');g.restore();drawCar(g,124,176,9.2,-.22,{load:5});return c.toDataURL('image/png')};
const logo=async()=>{const b=await(await fetch('icon.png')).blob();if(b.type!='image/png')throw 0;return new Promise((ok,no)=>{const r=new FileReader;r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)})};
const desk=async()=>{
const d=window.claude?.use&&await claude.use('desktop');
if(!d)return;
if(d.app?.dock){const set=u=>d.app.dock.setIcon(u);logo().then(set).catch(()=>set(icon())).catch(()=>{});return}
const offer=s=>{const open=s=='installed'&&d.install.open;if(s=='opened'||s=='cancelled')return;$$('.install').forEach(b=>{b.hidden=!open&&s!='available';b.textContent=open?'Open app':'Install app';b.onclick=()=>d.install[open?'open':'request']().then(offer,()=>{})})};
offer(await d.install?.state());
};
desk().catch(()=>{});

// the calendar: every day is a small card, and the chosen day opens beside it
const VC=$('v-calendar'),MS=[],seenEv=new Set();
for(let m=now.slice(0,7);m<edge.slice(0,7);m=ds(dn(m+'-28')+4).slice(0,7))MS.push(m);
let month=MS[0],picked='',only='all',rows=[];
const hold=(e,d)=>!/until|no date/i.test(e.k)&&(ymd(e.s)==d||!/week/i.test(e.k)&&ymd(e.s)<d&&e.e>=d+'T06:00');
const eventsOn=d=>ev.filter(e=>hold(e,d)&&e.e>=now);
const hoursOf=(s,e,d)=>{const h=x=>{const n=dn(x)-dn(d);return n<0?0:n>0?24:+x.slice(11,13)+x.slice(14,16)/60};return[h(s),h(e)]};
const spanOn=(e,d)=>/week/i.test(e.k)?null:/days|all day/i.test(e.k)?(e.conf||/all day/i.test(e.k)?[9,17]:null):hoursOf(e.s,e.e,d);
const hits=(h,list,not)=>h?list.filter(m=>m.h&&m.id!=not&&h[0]<m.h[1]&&m.h[0]<h[1]):[];
// everything of yours on a day: saved events, your own plans and your calendar, each thing once
const mineOn=d=>{
const l=eventsOn(d).filter(e=>has(e.id)||e.got).map(e=>({id:e.id,n:e.n,h:spanOn(e,d),e}));
for(const b of dayBusy(d)){const m=b.m&&l.find(x=>b.m.includes(x.id));if(m)m.b=b;else l.push({id:keyOf(b),n:b.t||'Busy',h:hoursOf(b.s,b.e,d),b})}
return l.sort((a,b)=>(a.h?.[0]??-1)-(b.h?.[0]??-1));
};
const pairs=l=>l.flatMap((a,i)=>a.h?l.slice(i+1).filter(b=>b.h&&(a.e||b.e||a.b.o||b.b.o)&&a.h[0]<b.h[1]&&b.h[0]<a.h[1]).map(b=>[a,b]):[]);
const ck=h=>{const m=Math.round(h*60),H=Math.floor(m/60)%24,M=m%60;return(H%12||12)+(M?':'+String(M).padStart(2,'0'):'')+(H<12?' AM':' PM')};
const hs=([a,z])=>{if(a<=0&&z>=24)return'All day';const x=ck(a),y=z>=24?'midnight':ck(z);return(x.slice(-2)==y.slice(-2)?x.slice(0,-3):x)+'–'+y};
const X0=7,at17=h=>Math.max(0,Math.min(100,(h-X0)/(24-X0)*100));
const blocks=l=>l.filter(m=>m.h).map(m=>`<b class="${m.e?'sv':''}" style="left:${at17(m.h[0])}%;right:${100-at17(m.h[1])}%"></b>`).join('');
const mixOf=l=>`background:linear-gradient(90deg,var(--a) ${Math.round(l.reduce((s,e)=>s+(e.l=='ab'?.5:e.l=='a'?1:0),0)/(l.length||1)*100)}%,var(--b) 0)`;
const focusKept=(root,fn)=>{const a=document.activeElement,k=root.contains(a)&&['data-id','data-day','data-only','data-del','data-edit','data-go','data-m'].map(n=>a.hasAttribute(n)&&`[${n}="${CSS.escape(a.getAttribute(n))}"]`).find(Boolean);fn();if(k)root.querySelector(k)?.focus({preventScroll:true})};
const drawMonth=flip=>focusKept(VC,()=>{
const t=ymd(now);if(month<t.slice(0,7))month=t.slice(0,7);
if(picked<t){picked=t;for(let n=dn(t);n<dn(edge);n++)if(eventsOn(ds(n)).length||mineOn(ds(n)).length){picked=ds(n);month=picked.slice(0,7);break}}
let yr=MS[0].slice(0,4);
$('months').innerHTML=MS.filter(m=>m>=t.slice(0,7)).map(m=>{const n=ev.filter(e=>e.s.startsWith(m)&&e.e>=now).length,y=m.slice(0,4)!=yr?`<span class="mo yr">${yr=m.slice(0,4)}</span>`:'';return`${y}<button class="mt" data-m="${m}"${m==month?' aria-current="true"':''} aria-label="${fmt(m+'-01',{month:'long',year:'numeric'})}, ${many(n,'event')}">${fmt(m+'-01',{month:'short'})}<span>${n||'–'}</span></button>`}).join('');
const a=dn(month+'-01'),len=dn(ds(dn(month+'-28')+4).slice(0,8)+'01')-a;
let free=0,left=0,bad=0,cells='';const sv=new Set;
const i0=month==t.slice(0,7)?Math.max(0,dn(t)-dow(dn(t))-a):0;
for(let i=i0;i<len;i++){
const d=ds(a+i),n=i+1,st=i>i0?'':` style="grid-column:${dow(a+i)+1}"`;
if(d<t){cells+=`<span class="dy past"${st}><span class="n">${n}</span></span>`;continue}
const es=eventsOn(d),mine=mineOn(d),s=mine.filter(m=>m.e).length,x=pairs(mine).length,fit=es.filter(e=>!hits(spanOn(e,d),mine,e.id).length).length;
left++;mine.forEach(m=>m.e&&sv.add(m.id));bad+=x?1:0;if(!mine.length)free++;
cells+=`<button class="dy${es.length?'':' none'}${d==t?' today':''}" data-day="${d}"${st} aria-pressed="${d==picked}" tabindex="${d==picked||picked.slice(0,7)!=month&&d==(t>month?t:month+'-01')?0:-1}" aria-label="${fmt(d,{weekday:'long',month:'long',day:'numeric'})}. ${es.length?many(es.length,'event'):'No events'}${mine.length&&es.length?`, ${fit} fit`:''}. ${mine.length?`You have ${many(mine.length,'plan')}`:'You are free'}${x?', two at the same time':''}"><span class="n">${n}</span>${s?'<span class="rib"></span>':''}${x?'<span class="ex">!</span>':''}<span class="lane">${blocks(mine)}</span><i class="sp"${es.length?` style="${mixOf(es)}"`:''}></i><span class="c">${es.length?mine.length?`<b>${fit}</b><em> of ${es.length} fit</em>`:`<b>${es.length}</b><em> event${es.length==1?'':'s'}</em>`:''}</span></button>`}
$('grid').innerHTML=cells;
const name=fmt(month+'-01',{month:'long'}),any=using()||items().length;
$('csum').textContent=any?`${name}: ${sv.size?many(sv.size,'saved event'):'no saved events yet'}, and you are free on ${free} of ${many(left,'day')}.${bad?` On ${many(bad,'day')} two things are at the same time, look for the “!”.`:''}`:'Press a day to see its events. Add your plans or connect your calendar to see what fits.';
drawDay(flip);
});
const SRC=b=>b.o?b.w?'Your plan, every week':'Your plan':cl?.src=='google'?'In Google Calendar':'From your calendar file';
const drawDay=flip=>{
const d=picked,es=eventsOn(d),mine=mineOn(d),c=$('dayc'),x=pairs(mine),fit=es.filter(e=>!hits(spanOn(e,d),mine,e.id).length),pl=mine.filter(m=>!m.e);
rows=mine;
const sum=`${mine.length?many(mine.length,'thing')+' of yours':'You are free all day'}. ${es.length?mine.length?`${fit.length} of ${many(es.length,'event')} ${fit.length==1?'fits':'fit'}.`:many(es.length,'event')+' to choose from.':'No events on this list.'}`;
const evRow=e=>{
const h=spanOn(e,d),y=hits(h,mine,e.id),far=m=>!/online/i.test(e.w)&&!/online/i.test(m.e?.w||''),nr=h&&!y.length&&mine.find(m=>m.h&&m.id!=e.id&&far(m)&&(h[0]>=m.h[1]?h[0]-m.h[1]:m.h[0]-h[1])<.5);
const s=e.got?['go','In your calendar']:y.length?['off',`Same time as ${and(y.slice(0,2).map(m=>m.n))}, ${hs(y[0].h)}`]:nr?['off',`Less than 30 minutes from ${nr.n}`]:mine.some(m=>m.id!=e.id)?['go','Fits your day']:['',''];
return`<li class="it ${e.l}" data-h="${h?h[0]:''}"><details data-ev="${e.id}"${seenEv.has(e.id)?' open':''}><summary><span class="when">${nb(h?/days|all day/i.test(e.k)?e.k:hs(h):e.k||'Any time')} ${pills(e)}</span><h3>${esc(e.n)}</h3><span>${esc(e.w)}. <b>${esc(e.p)}</b>${e.z?'. '+win(e.z):''}</span>${s[1]?`<span class="cn ${s[0]}">${esc(s[1])}</span>`:''}</summary><p>${esc(e.what)} ${esc(e.g)}.${e.pv?' '+esc(e.pv.how)+'.':''}</p>${whyNote(e)}<div class="acts"><a class="btn full" href="${esc(e.u)}">Event page</a>${e.got?'':gl(e)}<button class="plain" data-inv="${e.id}">Copy for a friend</button></div></details>${saveBtn(e)}</li>`};
const plRow=(m,i)=>`<li class="it own" data-h="${m.h[0]}"><span class="when">${nb(hs(m.h))}</span><h3>${esc(m.n)}</h3><span class="soft">${SRC(m.b)}</span><div class="acts">${m.b.o?`<button data-edit="${m.b.o}">Change</button>`:''}<button data-del="${i}">Delete</button></div></li>`;
const list=[...(only=='fit'?[]:mine.map((m,i)=>m.e?null:[m.h[0],plRow(m,i)]).filter(Boolean)),...(only=='fit'?fit:only=='mine'?es.filter(e=>has(e.id)||e.got):es).map(e=>[spanOn(e,d)?.[0]??-1,evRow(e)])].sort((a,b)=>a[0]-b[0]);
c.innerHTML=`<header><button data-go="-1" aria-label="Day before"${d<=ymd(now)?' disabled':''}>‹</button><div><h2 id="dayh">${fmt(d,{weekday:'long'})}, ${fmt(d,{month:'long',day:'numeric'})}${yearOf(d)}</h2><p>${sum}</p></div><button data-go="1" aria-label="Next day"${ds(dn(d)+1)>=edge?' disabled':''}>›</button></header>
<div class="hr" id="hr" title="Press an hour to add a plan"><div class="rd">${blocks(mine)}</div>${[8,12,16,20].map(h=>`<span style="left:${at17(h)}%">${ck(h)}</span>`).join('')}<canvas id="dcar" aria-hidden="true"></canvas></div>
${x.length?`<div class="clash"><b>At the same time</b>${x.map(([p,q])=>`<p>${esc(p.n)} and ${esc(q.n)}, ${hs([Math.max(p.h[0],q.h[0]),Math.min(p.h[1],q.h[1])])}</p>`).join('')}<div>${[...new Set(x.flat())].map(m=>`<button data-del="${mine.indexOf(m)}">${m.e?'Remove':'Delete'} ${esc(m.n.length>34?m.n.slice(0,32)+'…':m.n)}</button>`).join('')}</div></div>`:''}
<div class="pick"><div class="seg">${[['all','All',es.length+pl.length],['fit','Fits',fit.length],['mine','Mine',mine.length]].map(([k,t,n])=>`<button data-only="${k}" aria-pressed="${only==k}">${t} ${n}</button>`).join('')}</div><button data-add="1">Add a plan</button></div>
<ul class="its">${list.map(r=>r[1]).join('')||`<li class="hint">${only=='mine'?'Nothing of yours on this day yet.':only=='fit'?'No event fits this day.':'No event on this list is on this day. Most hosts post a date only a few weeks ahead.'}</li>`}</ul>`;
paint();
const first=d==ymd(now)?+now.slice(11,13)+now.slice(14,16)/60:mine.find(m=>m.h)?.h[0]??es.map(e=>spanOn(e,d)).find(Boolean)?.[0]??12;
if(flip){dx=0;if(!calm)c.animate([{transform:`perspective(1400px) rotateY(${flip>0?-70:70}deg)`,opacity:.2},{transform:'none',opacity:1}],{duration:280,easing:'cubic-bezier(.2,.8,.3,1)'})}
drive(Math.max(X0+.6,Math.min(23.4,first)));
};
// the pickup on the hours of the day
let dx=null,dh=12,dgo=0,dth=0,dsp=0,draf=0;
const dcar=()=>{
const c=$('dcar');if(!c||dx==null)return;
const R=52,D=Math.min(3,devicePixelRatio||1),g=c.getContext('2d');
if(c.width!=Math.round(2*R*D))c.width=c.height=Math.round(2*R*D);
g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,2*R,2*R);
drawCar(g,R,R,1.75,dth,{roll:0,pitch:0,spin:dsp,load:Math.min(6,mineOn(picked).filter(m=>m.e).length*2),night:getComputedStyle(c).color=='rgb(255, 255, 255)'});
c.style.transform=`translateX(${dx-R}px)`;
};
const drive=h=>{
const w=$('hr')?.clientWidth;dh=h;if(!w)return;
dgo=at17(h)/100*w;if(calm||dx==null)dx=dgo;
const step=()=>{draf=0;const g=dgo-dx;if(Math.abs(g)<.4){dx=dgo;dcar();return}const v=Math.sign(g)*Math.min(Math.abs(g)*.14+.3,11),to=g<0?Math.PI:0;dx+=v;dsp+=Math.abs(v)/4.4;dth+=(to-dth)*.25;dcar();draf=requestAnimationFrame(step)};
dcar();if(!draf&&!calm)draf=requestAnimationFrame(step);
};
const choose=(d,o={})=>{const back=d<picked;picked=d;month=d.slice(0,7);if(!o.keep)only='all';drawMonth(back?-1:1);if(o.focus)VC.querySelector(`[data-day="${d}"]`)?.focus({preventScroll:true});
if(o.look&&getComputedStyle(VC.querySelector('.left')).position!='sticky')VC.scrollTo({top:$('dayc').offsetTop-$('months').offsetHeight-10,behavior:calm?'auto':'smooth'})};
const seeDay=d=>{picked=d;month=d.slice(0,7);only='all';const t=tab;to('calendar');if(t=='calendar')drawMonth(1);choose(d,{look:1})};

// questions before something is deleted
const askBox=(t,m,l)=>{$('gh').textContent=t;$('gt').textContent=m;$('gb').replaceChildren(...l.map(([n,c,fn])=>typeof fn=='string'?Object.assign(document.createElement('a'),{className:'btn',href:fn,textContent:n}):Object.assign(document.createElement('button'),{className:c,textContent:n,onclick(){$('gdlg').close();fn?.()}})));$('gdlg').showModal()};
const hideIt=b=>{const k=keyOf(b);hide.add(k);apply();toast('Hidden in this app. Your real calendar did not change.','Undo',()=>{hide.delete(k);apply()})};
const drop=m=>{
const b=m.b;
if(m.e&&has(m.id)){toggle(m.id);return}
if(b.o){const old=plan[b.o],gone=o=>{write(b.o,o);apply();toast('Deleted.','Undo',()=>{write(b.o,old);apply()})};
if(!old.d.length)return gone({x:1});
return askBox(`Delete ${old.n}?`,'This plan repeats every week.',[['Only this day','full',()=>gone({...old,no:[...old.no,ymd(b.s)]})],['Every week','',()=>gone({x:1})],['Keep it','plain']])}
if(cl?.src!='google')return hideIt(b);
const can=mcp&&b.g?.i&&b.g.one,l=/^https:\/\//.test(b.g?.l||'')&&b.g.l;
askBox(`Delete ${b.t||'this entry'}?`,can?'It is in your Google Calendar. Google keeps deleted entries in its trash for a while.':'It repeats or has guests, so delete it in Google Calendar itself. You can also hide it here.',[...(can?[['Delete in Google Calendar','full',()=>gdel(b)]]:l?[['Open Google Calendar','',l]]:[]),['Only hide it here','',()=>hideIt(b)],['Keep it','plain']]);
};
const gdel=async b=>{
toast('Deleting…');
try{await call('delete_event',{eventId:b.g.i,...(cl.cals[b.c]?.id&&{calendarId:cl.cals[b.c].id}),notificationLevel:'NONE'});cl.list=cl.list.filter(x=>x!==b);apply();toast('Deleted in Google Calendar.')}
catch(x){toast(trouble(x?.code||'')[0])}
};
const gput=async o=>{
const r=await call('create_event',{summary:o.n,startTime:o.s+':00',endTime:o.e+':00',timeZone:NY,...(o.a&&{allDay:true}),...(o.w&&{location:o.w}),...(o.u&&{description:o.u}),notificationLevel:'NONE'}),g=r.event||r;
cl.list=[...cl.list,...match([{s:o.s,e:o.e,t:o.n,x:o.u||'',c:0,...(o.a&&{a:1}),...(g.id&&{g:{i:g.id,l:g.htmlLink,one:true}})}])];
};
const addG=async id=>{const e=by[id]||plan[id],days=loose(e)||/all day/i.test(e.k);toast('Adding…');try{await gput({n:e.n,u:e.u,w:e.w,...(days?{a:1,s:ymd(e.s)+'T00:00',e:ds(dn(e.e)+1)+'T00:00'}:{s:e.s,e:e.e})});apply();toast('Added to Google Calendar.')}catch(x){toast(trouble(x?.code||'')[0])}};

// add or change a plan of your own
let pid=null,wdays=new Set();
const two=h=>String(Math.floor(h)).padStart(2,'0')+':'+String(Math.round(h%1*60)).padStart(2,'0');
const drawPw=()=>{$('pw').innerHTML=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((n,i)=>`<button type="button" data-w="${i}" aria-pressed="${wdays.has(i)}" aria-label="${n}">${n.slice(0,3)}</button>`).join('')};
const openPlan=(d,h=18,id=null)=>{
const p=id&&plan[id];pid=id;wdays=new Set(p?.d||[]);
$('ph').textContent=id?'Change this plan':'Add a plan';$('pok').textContent=id?'Save it':'Add it';
$('pn').value=p?.n||'';$('pd').value=p?ymd(p.s):d;$('pd').max=$('pz').max=ds(dn(edge)-1);$('pa').checked=!!p?.a;
$('ps').value=p&&!p.a?p.s.slice(11):two(h);$('pe').value=p&&!p.a?p.e.slice(11):two(Math.min(23.5,h+2));$('pz').value=p?.a?ds(dn(p.e)-1):$('pd').value;
$('pg').checked=false;$('pgl').dataset.ok=mcp&&cl?.src=='google'&&!id?1:'';
drawPw();pcheck();$('pdlg').showModal();$('pn').focus();
};
const draft=()=>{
const d=$('pd').value,s=$('ps').value,z=$('pe').value,o={o:1,n:$('pn').value.trim().slice(0,80),d:[...wdays].sort(),no:plan[pid]?.no||[]};
if(!isDay(d))return null;
if($('pa').checked){const l=!wdays.size&&$('pz').value>=d?$('pz').value:d;return{...o,a:1,s:d+'T00:00',e:ds(dn(l)+1)+'T00:00'}}
return s&&z?{...o,a:0,s:`${d}T${s}`,e:`${ds(dn(d)+(z<=s?1:0))}T${z}`}:null;
};
const pcheck=()=>{
const a=$('pa').checked,o=draft(),l=o?times('',o):[],sv=ahead().filter(i=>!loose(i)),x=new Set(),p=$('pst');
$('ptm').hidden=a;$('pl').hidden=!a||wdays.size>0;$('pgl').hidden=!$('pgl').dataset.ok||wdays.size>0;
for(const t of l){for(const i of sv)if(t.s<i.e&&i.s<t.e)x.add(i.n);if(!wdays.size)for(const b of own)if((!pid||b.o!=pid)&&t.s<b.e&&b.s<t.e)x.add(b.t||'a busy time')}
const n=[...x];p.className='cn '+(!o?'':n.length?'off':'go');
p.textContent=!o?'Choose the day and the hours.':n.length?`At the same time as ${n.length>3?n.slice(0,3).join(', ')+' and more':and(n)}. You can still add it.`:'Nothing else of yours is at that time.';
};
$('pdlg').addEventListener('input',()=>pcheck());
$('pd').addEventListener('change',()=>{if($('pz').value<$('pd').value)$('pz').value=$('pd').value;pcheck()});
$('pw').onclick=x=>{const b=x.target.closest('button');if(!b)return;const w=+b.dataset.w;wdays.has(w)?wdays.delete(w):wdays.add(w);b.setAttribute('aria-pressed',wdays.has(w));pcheck()};
$('pn').onkeydown=x=>{if(x.key=='Enter'){x.preventDefault();$('pok').click()}};
$('pno').onclick=()=>$('pdlg').close();
$('pok').onclick=async()=>{
const o=draft(),p=$('pst');
if(!o?.n){p.className='cn off';p.textContent=o?'Write what it is, for example Work.':'Choose the day and the hours.';if(o)$('pn').focus();return}
if($('pg').checked&&!$('pgl').hidden){p.className='cn';p.textContent='Adding it to Google Calendar…';try{await gput(o)}catch(x){p.className='cn off';p.textContent=trouble(x?.code||'')[0];return}$('pdlg').close();picked=ymd(o.s);month=picked.slice(0,7);apply();toast('Added to Google Calendar.');return}
const id=pid||'my-'+Date.now().toString(36),old=plan[id],ed=!!pid;
write(id,o);$('pdlg').close();const f=times(id)[0];if(f&&!(ed&&o.d.length)){picked=ymd(f.s)<ymd(now)?ymd(now):ymd(f.s);month=picked.slice(0,7)}
apply();toast(ed?'Changed.':o.d.length?'Added to every week.':'Added.','Undo',()=>{write(id,old||{x:1});apply()});
};

// a whole month at once: at most one event a day and two a week, nothing paid or full, and only what fits
const weekOf=d=>Math.floor((dn(d)+4)/7);
// the events the month's plan would add now; it only looks, so the assistant's card can show them first
const pickMonth=(month0=month)=>{
const per={},used=new Set(),got=[];
for(const i of ahead())if(!loose(i)){const d=ymd(i.s);used.add(d);per[weekOf(d)]=(per[weekOf(d)]||0)+1}
const score=e=>(e.fit||0)*3+(e.top?1:0)+(e.c?.[1]===0?.3:0);
for(const e of ev.filter(e=>e.s.startsWith(month0)&&e.s>now&&!e.conf&&!e.full&&!loose(e)&&!has(e.id)&&!e.got&&!(e.c&&e.c[0]>0)).sort((a,b)=>score(b)-score(a)||order(a,b))){
const d=ymd(e.s),w=weekOf(d),h=spanOn(e,d);
if(used.has(d)||(per[w]||0)>1||hits([h[0]-.5,h[1]+.5],mineOn(d),e.id).length)continue;
used.add(d);per[w]=(per[w]||0)+1;got.push(e);
}
return got;
};
const fillMonth=(month0=month)=>{
const got=pickMonth(month0),name=fmt(month0+'-01',{month:'long'});
if(!got.length){toast(`Nothing more to add in ${name}. It saves at most two events a week, and only free ones that fit.`);return got}
const t=newT();
for(const e of got)plan[e.id]={...card0(e),t};store();later();fresh();
toast(`Saved ${many(got.length,'event')} in ${name} that fit${me()?' you and':''} your days.`,'Undo',()=>{const t=newT();for(const e of got)plan[e.id]={x:1,t};store();later();fresh()});
return got;
};
$('addp').onclick=()=>openPlan(picked);
$('fill').onclick=()=>fillMonth();
$('nextf').onclick=()=>{for(let n=dn(picked)+1;n<dn(edge);n++){const d=ds(n);if(eventsOn(d).length&&!mineOn(d).length){choose(d,{look:1});return}}toast('No later free day with events on this list.')};
$('months').onclick=x=>{const b=x.target.closest('[data-m]');if(!b)return;month=b.dataset.m;const t=ymd(now),l=ev.find(e=>e.s.startsWith(month)&&e.s>=t);choose(month==t.slice(0,7)?t:l?ymd(l.s):month+'-01');b.isConnected||VC.querySelector(`[data-m="${month}"]`)?.focus({preventScroll:true})};
$('grid').onclick=x=>{const b=x.target.closest('[data-day]');if(b)choose(b.dataset.day,{focus:1,look:1})};
$('grid').onkeydown=x=>{const s={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[x.key],b=x.target.closest('[data-day]');if(!s||!b)return;x.preventDefault();const d=ds(dn(b.dataset.day)+s);if(d>=ymd(now)&&d<edge)choose(d,{focus:1})};
$('dayc').addEventListener('click',x=>{
if(x.target.closest('#hr')){const r=$('hr').getBoundingClientRect(),h=Math.min(22,Math.max(X0,Math.floor(X0+(x.clientX-r.x)/r.width*(24-X0))));openPlan(picked,h);return}
const b=press(x);if(!b)return;const d=b.dataset;
if(d.go)choose(ds(dn(picked)+ +d.go),{keep:1});
else if(d.only){only=d.only;focusKept(VC,drawDay)}
else if(d.add)openPlan(picked);
else if(d.edit)openPlan(picked,18,d.edit);
else if(d.del)drop(rows[d.del]);
else if(d.inv){const e=by[d.inv];copy(`${e.n}\n${when(e)}\n${e.w}. ${e.p}.${e.z?' '+e.z+'.':''}${e.pv?' '+e.pv.name+': '+e.pv.how+'.':''}\n${e.u}\n\nWant to come with me?`,'Copied. Paste it in a message to a friend.')}
});
$('dayc').addEventListener('toggle',x=>{const i=x.target.dataset?.ev;if(i)x.target.open?seenEv.add(i):seenEv.delete(i)},true);
for(const t of['pointerover','focusin'])$('dayc').addEventListener(t,x=>{const h=x.target.closest('[data-h]')?.dataset.h;if(h)drive(Math.max(X0+.6,Math.min(23.4,+h)))});
new ResizeObserver(()=>{if(!VC.hidden&&$('hr')){dx=at17(dh)/100*$('hr').clientWidth;drive(dh)}}).observe($('dayc'));

// your resume: read in this browser and turned into topics; the file itself is not kept
const GROUPS=['What you do','Your field','What you look for'];
let dr=null;
const learn=()=>{
const m=me(),r=m&&Object.keys(m.on).length?rate(m.on,ev):new Map;
for(const e of Object.values(by)){const x=r.get(e.id);e.you=!!x?.yes;e.why=x?.why||[];e.fit=x?.s||0}
$('foryou').hidden=!r.size;$('mycv').textContent=m?'My resume':'Add resume';
};
const AIS=['agents','llm','coding','rag','evals','voice','ar','ml'],SAY={rag:'RAG',web:'web apps',infra:'cloud systems',evals:'testing AI',coding:'coding with AI',llm:'LLM apps',startup:'startups'};
const best=on=>Object.entries(on).filter(([k])=>part(k)<2).map(([k,w])=>[w+(AIS.includes(k)?1.5:0),k]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
const an=r=>/^([AEFHILMNORSX][A-Z]|[AEIOaeio]|[Uu][^xXiIsSnN])/.test(r)?'an':'a';
const hello=o=>{const b=best(o.on),l=b.filter(k=>part(k)==0&&k!='fde'&&k!='soft').slice(0,2),d=b.find(k=>part(k)==1&&(o.on[k]>1||!l.length)),r=o.r.trim(),n=o.n.trim();return`Hi, I’m ${n?n.split(' ')[0]:r?'':'…'}${r?`${n?', ':''}${an(r)} ${r.split(' ').map(w=>/^[A-Z][a-z]/.test(w)?w.toLowerCase():w).join(' ')}`:''}.${l.length?` I work on ${and(l.map(k=>SAY[k]||topicOf[k][1]))}.`:''}${d?` My field is ${topicOf[d][1]}.`:''}${o.on.job?' I am looking for my next job.':''} What are you building?`};
const rtold=(m,bad)=>{$('rst').className='cn'+(bad?' off':m?' go':'');$('rst').textContent=m};
const drawTop=()=>{
$('rtop').innerHTML=GROUPS.map((g,i)=>`<fieldset><legend>${g}</legend><div class="seg">${TK.filter(t=>part(t[0])==i).map(([k,l])=>`<button type="button" data-t="${k}" aria-pressed="${!!dr.on[k]}">${l[0].toUpperCase()+l.slice(1)}</button>`).join('')}</div></fieldset>`).join('');
};
const count=()=>{const n=ev.filter(e=>e.you&&e.e>=now).length;$('rdone').textContent=n?`Show my ${many(n,'event')}`:'Done'};
// every answer is kept at once; the greeting follows the answers until you write your own
const keepMe=()=>{if(!dr.own)dr.say=$('rsay').value=hello(dr);write('me',{me:1,n:dr.n,r:dr.r,say:dr.own?dr.say:'',src:dr.src,on:dr.on,ai:{}});learn();count();$('rrm').hidden=false};
const openMe=()=>{
const m=me();dr={on:{...m?.on},n:m?.n||'',r:m?.r||'',say:m?.say||'',src:m?.src||'',own:!!m?.say};
$('rn').value=dr.n;$('rr').value=dr.r;$('rsay').value=dr.say||(m?hello(dr):'');$('rtext').value='';$('rpd').open=false;$('rrm').hidden=!m;
rtold(dr.src?`Read from ${dr.src}.`:'');drawTop();count();$('rdlg').showModal();
};
const readText=(lines,src)=>{
const text=lines.map(l=>l.t).join('\n');
if(text.replace(/\s/g,'').length<120){rtold(/pdf$/i.test(src)?'This PDF is a picture of a page, so there is no text in it. Paste the text here instead.':'This is too short to read as a resume.',1);$('rpd').open=true;return}
const w=who(lines),keepOn=Object.fromEntries(Object.entries(dr.on).filter(([k,w])=>part(k)==2&&w>1));
dr={...dr,on:{...topics(text),...keepOn},n:w.name||dr.n,r:w.role||dr.r,src:src.slice(0,120)};
$('rn').value=dr.n;$('rr').value=dr.r;drawTop();keepMe();
const n=ev.filter(e=>e.you&&e.e>=now).length;
rtold(`Done. ${many(n,'event')} fit you. Check the answers below and change what is wrong.`);$('rpd').open=false;
};
$('rfile').onchange=async x=>{
const fl=x.target.files[0];x.target.value='';if(!fl)return;
if(fl.size>3e7){rtold('This file is very big. Choose a smaller one, or paste the text.',1);return}
rtold('Reading your resume…');
try{readText(await readDoc(new Uint8Array(await fl.arrayBuffer()),fl.name),fl.name)}
catch(e){rtold({locked:'This file has a password. Save a copy without it, or paste the text here.',old:'This is an old Word file (.doc). Save it as a PDF or .docx, or paste the text here.'}[e?.message]||'This file could not be read. Try a PDF or Word file, or paste the text here.',1);$('rpd').open=true}
};
$('ruse').onclick=()=>readText(asLines($('rtext').value),'the text you pasted');
$('rtop').onclick=x=>{const b=x.target.closest('[data-t]');if(!b)return;const k=b.dataset.t;if(dr.on[k])delete dr.on[k];else dr.on[k]=3;b.setAttribute('aria-pressed',!!dr.on[k]);keepMe()};
$('rn').oninput=()=>{dr.n=$('rn').value;keepMe()};
$('rr').oninput=()=>{dr.r=$('rr').value;keepMe()};
$('rsay').oninput=()=>{dr.say=$('rsay').value;dr.own=!!dr.say.trim();write('me',{me:1,n:dr.n,r:dr.r,say:dr.own?dr.say:'',src:dr.src,on:dr.on,ai:{}})};
$('rdlg').addEventListener('close',()=>{learn();apply();if(tab=='plan')drawPlan()});
$('rdone').onclick=()=>{const n=ev.some(e=>e.you&&e.e>=now);$('rdlg').close();if(n){q=$('q').value='';from=null;f.line='all';for(const k of F)f[k]=false;set({you:true});pos.events=0;to('events');view.scrollTop=0}};
$('rrm').onclick=()=>{const old=plan.me;write('me',{x:1});f.you=false;set({});$('rdlg').close();toast('Removed. Nothing of your resume is left here.','Undo',()=>{write('me',old);learn();apply()})};
$('mycv').onclick=openMe;
// your own flash card: who you are in front, what to say on the back
const mineCard=()=>{
const m=me();
if(!m)return`<div class="ask"><div><h2>Make it personal</h2><p>Add your resume. The app picks the events that fit you and makes a card with what to say to a founder.</p></div><button class="full" data-cv="1">Add my resume</button></div>`;
const l=best(m.on).map(k=>topicOf[k][1]),over=!!side.get('me'),up=s=>s&&s[0].toUpperCase()+s.slice(1);
return`<article class="card me${over?' over':''}" aria-label="My card"><button class="turn" data-turn="me" aria-label="Turn over my card" aria-pressed="${over}">${TURN}</button><div class="face front"><div class="up"><p class="when">My card</p><h3>${esc(m.n||'Your name')}</h3><p>${esc(m.r)}</p></div><div class="low"><p>${esc(up(l.slice(0,6).join(', ')))||'No topics yet'}</p></div></div><div class="face back"><div class="up"><p class="nm">What I say first</p><p>${esc(m.say||hello(m))}</p></div><div class="low"><button data-say="1">Copy</button><button data-cv="1">Change</button></div></div></article>`};

// the assistant's panel: beside the page on a wide screen, a sheet over the page on a phone
const AK='nyc-ai-events-ask',panel=$('assistant'),big=matchMedia('(min-width:1061px)');
// asking(on) shows or hides it. With move, the visitor chose it: remember the choice and move the focus.
const asking=(on,move)=>{
if(!panel)return;
panel.hidden=!on;document.body.classList.toggle('asking',on);
$$('[aria-controls="assistant"]').forEach(b=>b.setAttribute('aria-expanded',on));
if(!move)return;
if(big.matches)try{localStorage.setItem(AK,on?'1':'0')}catch(_){}
(on?$('ns-input')||$('assistant-heading'):$(big.matches?'asstb':'asstf'))?.focus({preventScroll:true});
};
// open beside the page on a wide screen unless the visitor closed it there; closed on a phone until asked for
const rest=()=>{let was=null;try{was=localStorage.getItem(AK)}catch(_){}asking(big.matches&&was!='0')};
$$('[aria-controls="assistant"]').forEach(b=>b.onclick=()=>asking(panel.hidden,1));
if($('asstx'))$('asstx').onclick=()=>asking(false,1);
addEventListener('keydown',x=>{if(x.key=='Escape'&&!big.matches&&panel&&!panel.hidden&&!document.querySelector('dialog[open]'))asking(false,1)});
big.addEventListener('change',rest);rest();

check();learn();drawCon();drawEvents();drawMore();where();route();link().catch(()=>{});
setInterval(()=>{const n=nyNow(),k=()=>ev.filter(e=>e.e<now).length+ymd(now),a=k();now=n;if(k()!=a){check();drawEvents();drawMore();if(tab=='conferences')drawConf();if(tab=='calendar'&&!document.querySelector('dialog[open]'))drawMonth();if(tab=='plan'&&!document.activeElement?.dataset?.k)drawPlan()}},60000);

// the day the list was last checked, in the note under the road
if($('upd')&&UPDATED)$('upd').textContent=UPDATED;

// ---- the page object: what the assistant may read and do ----
// Every method checks what it is given, changes the page through the same functions as the
// buttons above, and returns plain data. A refusal is {ok:false, reason, field} and changes
// nothing. The visitor's notes, resume and calendar never leave the page through these: the
// assistant sees which events are saved and at which step, and no more.
const STEPS=['Not going','Saved','Signed up','Went','In touch'];
const planRow=(i,up)=>{const e=by[i.id],c=i.e>=now?clash(i,up):[];return{...(e?brief(e,now):{event_id:i.id,name:i.n,when:when(i),date:ymd(i.s),where:i.w,price:i.p,getting_in:i.g,link:i.u,no_longer_listed:true}),step:STEPS[bin(i)],...(c.length&&{same_time_as:c.map(x=>x.n)}),...(noted(i)&&{has_notes:true})}};
const flag=l=>l.map(x=>has(x.event_id)?{...x,saved:true}:x);
const MONTHS=()=>MS.filter(m=>ev.some(e=>e.s.startsWith(m)&&e.s>now));
const MONTH_RULE='At most one event a day and two a week. Only free events that are not full and that fit the visitor\'s days.';
App.page={
// what the page shows right now
getState(){return{today:today(now),list:{upcoming_events:ev.filter(e=>e.e>=now&&!e.conf).length,upcoming_conferences:conf.filter(c=>c.e>=now).length,last_checked:UPDATED},page:{tab,showing:seen,search:q,...fromFilter(f)},plan:{saved_ahead:ahead().length,version:planVersion()}}},
// events from now on that match; the same test as the chips
findEvents(a={}){const r=search(a,now);return r.ok===false?r:{...r,events:flag(r.events),already_open:flag(r.already_open),...(r.no_date_yet&&{no_date_yet:flag(r.no_date_yet)})}},
getEvent(key){const e=eventFor(key);return e?{today:today(now),event:{...detail(e,now),saved:has(e.id)}}:{ok:false,reason:NOID,field:'event_id'}},
listCommunities(text){return communities(now,text)},
// What each change would do. A check only looks, and the change itself calls the same check
// first, so the card the visitor agrees to and the change that runs follow one rule.
// "binds" is what the visitor agrees to: if it differs when the change runs, nothing runs.
checkShow(a={}){
if(a.go_to_date&&!realDay(a.go_to_date))return{ok:false,reason:'go_to_date is not a date like 2027-01-31.',field:'go_to_date'};
const will={search:String(a.text||'').slice(0,80),...fromFilter(toFilter(a))},cur=App.page.getState().page;
const same=cur.tab=='events'&&!a.go_to_date&&!from&&!past&&Object.keys(will).every(k=>will[k]===cur[k]);
return{ok:true,...(same&&{unchanged:true}),will_show:will,...(a.go_to_date&&{go_to_date:a.go_to_date}),binds:{will_show:will,go_to_date:a.go_to_date||null}};
},
checkSave(key){
const e=by[eventFor(key)?.id??key];
if(!e)return{ok:false,reason:NOID,field:'event_id'};
const c=clash(e,ahead());
return{ok:true,...(has(e.id)&&{unchanged:true}),event:brief(e,now),...(c.length&&{same_time_as:c.map(x=>x.n)}),binds:{event_id:e.id,version:planVersion()}};
},
// only a saved event: never the visitor's own card or the times they blocked, which are not events
checkTakeOff(key){
const id=eventFor(key)?.id??key,i=items().find(x=>x.id==id);
if(!i)return{ok:false,reason:'That event is not on My plan.',field:'event_id'};
if(noted(plan[id]))return{ok:false,reason:'This card has the visitor\'s own steps or notes. Only the visitor can remove it, with Remove on the My plan tab.',field:'event_id'};
return{ok:true,event:{event_id:id,name:i.n,when:when(i),where:i.w},binds:{event_id:id,version:planVersion()}};
},
checkPlanMonth(m){
const open=MONTHS();
if(!open.includes(m))return{ok:false,reason:/^\d{4}-\d\d$/.test(m||'')?`No coming events are listed for ${m}.`:'month must look like 2027-01.',field:'month',months_with_events:open};
const got=pickMonth(m);
return{ok:true,...(!got.length&&{unchanged:true}),month:m,month_name:fmt(m+'-01',{month:'long',year:'numeric'}),events:got.map(e=>brief(e,now)),rule:MONTH_RULE,binds:{month:m,event_ids:got.map(e=>e.id),version:planVersion()}};
},
// set the chips and the search box, as a visitor would, and open the Events tab
showEvents(a={}){
const c=App.page.checkShow(a);if(!c.ok)return c;
q=$('q').value=c.will_show.search;from=null;past=false;side.clear();
set(toFilter(a));to('events');view.scrollTop=0;
let moved;
if(a.go_to_date){moved=[...new Set(stops.map(s=>s.d))].filter(d=>d!='0'&&d>=a.go_to_date).sort()[0];if(moved)jump(moved)}
return{ok:true,showing:seen,...(a.go_to_date&&{moved_to:moved||null}),page:App.page.getState().page};
},
// the saved events, with the step of each card; never the visitor's notes
readPlan(){const list=items(),up=list.filter(i=>i.e>=now),old=list.filter(i=>i.e<now);return{today:today(now),version:planVersion(),saved_ahead:up.length,ahead:up.slice(0,30).map(i=>planRow(i,up)),earlier_total:old.length,earlier:old.slice(-5).map(i=>planRow(i,up)),kept:stores?'In this browser only.':'This browser does not keep the plan.'}},
saveEvent(key){
const c=App.page.checkSave(key);if(!c.ok)return c;
const id=c.event.event_id,r=saveOne(id);if(!r.ok)return r;
if(!r.was)toast(`The assistant saved ${r.e.n}.`,'Undo',()=>{if(has(id))dropOne(id)});
return{ok:true,...(r.was&&{already_saved:true}),saved:brief(r.e,now),...(r.c.length&&{same_time_as:r.c.map(x=>x.n)}),saved_ahead:ahead().length,version:planVersion()};
},
// the assistant has no Undo of its own, so it takes off only cards without the visitor's steps or notes
takeOffPlan(key){
const c=App.page.checkTakeOff(key);if(!c.ok)return c;
const id=c.event.event_id,n=c.event.name,r=dropOne(id);if(!r.ok)return r;
toast(`The assistant took ${n} off My plan.`,'Undo',()=>{write(id,r.old);fresh()});
return{ok:true,removed:n,saved_ahead:ahead().length,version:planVersion()};
},
// "Plan this month for me": at most one event a day and two a week, nothing paid or full, and only what fits
planMonth(m){
const c=App.page.checkPlanMonth(m);if(!c.ok)return c;
const got=fillMonth(m);
return{ok:true,month:m,saved:got.map(e=>brief(e,now)),rule:MONTH_RULE,saved_ahead:ahead().length,version:planVersion()};
},
// the months the page can plan: those with events still to come
planMonths(){return MONTHS()},
checkClearPlan(v){return clearCheck(v)},
clearPlan(v){return clearAll(v)},
};
}

// The page starts only where its own elements are, so other code can load this file safely.
if(typeof document!=='undefined'&&document.getElementById('rows'))start();
