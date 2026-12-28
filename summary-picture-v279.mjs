// Colourful summary picture for LINE. Totals by community only: no names, no house, no contact.
import {reportTable,isFollowupReport} from './community-summary-core-v2228.mjs?v=2.0.238';

// icon = position in today-icons-3d.webp, or 'drop'. Every job has its own name, icon and header
// colours, so two pictures sent to the same group are not mistaken for one another.
export const JOBS={
 ncd:{name:'คัดกรองเบาหวาน ความดัน',about:'อายุ 35 ปีขึ้นไป',icon:3,color:'#e8437a',soft:'#ffe8f0',head:['#c2185b','#e8437a','#ff8a65']},
 growth:{name:'คัดกรองโภชนาการเด็ก',about:'เด็ก 0 - 5 ปี ชั่งน้ำหนัก วัดส่วนสูง',icon:6,color:'#d9620a',soft:'#fff0dc',head:['#a83f06','#d9620a','#f7a823']},
 child_development:{name:'คัดกรองพัฒนาการเด็ก',about:'อายุ 9, 18, 30, 42, 60 เดือน',icon:5,color:'#0b8a5f',soft:'#def8ec',head:['#046b4b','#0b8a5f','#7cc832']},
 elderly9:{name:'คัดกรองผู้สูงอายุ 9 ด้าน',about:'อายุ 60 ปีขึ้นไป',icon:4,color:'#7a4fe0',soft:'#efe9ff',head:['#5227b8','#7a4fe0','#c86ff0']},
 followup_dtx:{name:'ติดตามน้ำตาลปลายนิ้ว',about:'กลุ่มเสี่ยงเบาหวาน',icon:'drop',color:'#1476d6',soft:'#e2f1ff',head:['#0d4a9c','#1476d6','#35bdea']},
 followup_bp:{name:'ติดตามความดันที่บ้าน',about:'กลุ่มเสี่ยงความดัน',icon:0,color:'#0c7c86',soft:'#daf6f6',head:['#07535c','#0c7c86','#3ccfb4']}
};
export const OVERVIEW=['ncd','growth','child_development','elderly9'];
const FONT='"Noto Sans Thai","Sarabun","Leelawadee UI",Thonburi,Tahoma,system-ui,sans-serif';
const W=1080,INK='#1c2b4a',MUTED='#5c6b88';
const num=v=>Number(v||0).toLocaleString('th-TH');
const pct=v=>v==null?'—':v.toLocaleString('th-TH',{maximumFractionDigits:1})+'%';
export const canPicture=type=>Object.hasOwn(JOBS,type);
// The same four levels as the Local report. Give the real share, not a rounded one: 89.96% is not yet a pass.
export const LEVELS=[
 {key:'help',label:'เร่งช่วยเหลือ',range:'ไม่เกิน 50%',mark:'▲',color:'#d64545',ink:'#b3261e',soft:'#fde8e6'},
 {key:'follow',label:'ต้องติดตาม',range:'เกิน 50 ถึง 80%',mark:'◆',color:'#ef8a2b',ink:'#a84a00',soft:'#feeedd'},
 {key:'near',label:'ใกล้ถึงเป้า',range:'เกิน 80 ไม่ถึง 90%',mark:'■',color:'#e3b505',ink:'#7a5b00',soft:'#fdf5d3'},
 {key:'pass',label:'ผ่านเป้า',range:'90% ขึ้นไป',mark:'●',color:'#12a150',ink:'#0b7a3c',soft:'#def8ec'}];
export function level(p){
 if(p==null)return {key:'none',color:'#9aa6ba',ink:MUTED,soft:'#eef1f6',mark:'',label:'ไม่มีเป้าหมาย'};
 return LEVELS[p<=50?0:p<=80?1:p<90?2:3];
}
const thaiDay=v=>new Date(v+'T00:00:00Z').toLocaleDateString('th-TH',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const thaiTime=v=>new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
const short=v=>String(v).replace(/^ชุมชน/,'').trim()||String(v);

const GOOD='#12a150',WATCH='#f59e0b',BAD='#ef4a5f',LOW='#1476d6',GREY='#9aa6ba',KNOWN='#7a4fe0';
const SCREEN=[['normal','ปกติ',GOOD],['risk','กลุ่มเสี่ยง',WATCH],['suspect','สงสัยป่วย ต้องตรวจยืนยัน',BAD],['low','ค่าต่ำ ควรประเมิน',LOW,1],['unread','ยังไม่มีผล',GREY,1]];
const UNREAD=['unread','นอกช่วงกราฟอ้างอิง',GREY,1];
// Groups of each job: [group in the data, words, colour, hide when zero]. Names match the saved results.
export const RESULTS={
 ncd:[{item:'bp',title:'ความดันโลหิต',icon:3,groups:SCREEN},
  {item:'dm',title:'น้ำตาลในเลือด',icon:'drop',groups:SCREEN.map(g=>g[0]==='risk'?['risk','เสี่ยง หรือควรตรวจซ้ำ',WATCH]:g)},
  {item:'known',title:'ป่วยอยู่แล้ว (มีในทะเบียนโรค)',icon:2,note:'ป่วยก่อนเริ่มปีงบ ดูแลตามนัด ไม่นับเป้าของโรคที่เป็นอยู่แล้ว',groups:[['ht','ความดันสูงอย่างเดียว',KNOWN],['dm','เบาหวานอย่างเดียว',KNOWN],['both','เบาหวานและความดันสูง',KNOWN]]}],
 growth:[{item:'overall',title:'สรุปการเจริญเติบโต',icon:7,groups:[['good_growth','สูงดีสมส่วน',GOOD],['monitor','ควรเฝ้าระวัง',WATCH],['needs_followup','ควรติดตามโภชนาการ',BAD],['reference_unavailable','อ่านผลได้ไม่ครบ',GREY,1],['unread','ยังไม่มีผล',GREY,1]]},
  {item:'weight_for_height',title:'น้ำหนักเทียบส่วนสูง',icon:6,groups:[['ผอม','ผอม',BAD],['ค่อนข้างผอม','ค่อนข้างผอม',WATCH],['สมส่วน','สมส่วน',GOOD],['ท้วม','ท้วม',WATCH],['เริ่มอ้วน','เริ่มอ้วน',BAD],['อ้วน','อ้วน',BAD],UNREAD]},
  {item:'height_for_age',title:'ส่วนสูงตามอายุ',icon:7,groups:[['เตี้ย','เตี้ย',BAD],['ค่อนข้างเตี้ย','ค่อนข้างเตี้ย',WATCH],['ส่วนสูงตามเกณฑ์','ตามเกณฑ์',GOOD],['ค่อนข้างสูง','ค่อนข้างสูง',GOOD],['สูง','สูง',GOOD],UNREAD]},
  {item:'weight_for_age',title:'น้ำหนักตามอายุ',icon:2,groups:[['น้ำหนักน้อยกว่าเกณฑ์','น้อยกว่าเกณฑ์',BAD],['น้ำหนักค่อนข้างน้อย','ค่อนข้างน้อย',WATCH],['น้ำหนักตามเกณฑ์','ตามเกณฑ์',GOOD],['น้ำหนักค่อนข้างมาก','ค่อนข้างมาก',WATCH],['น้ำหนักมากเกินเกณฑ์','มากเกินเกณฑ์',BAD],UNREAD]}],
 child_development:[{item:'overall',title:'ผลประเมินพัฒนาการ',icon:5,groups:[['preliminary_normal','สมวัย (เบื้องต้น)',GOOD],['needs_further_assessment','ควรประเมินเพิ่ม',BAD],['incomplete','ประเมินยังไม่ครบ',GREY,1],['unread','ยังไม่มีผล',GREY,1]]}],
 elderly9:[{item:'people',title:'ภาพรวมรายคน',icon:4,groups:[['clear','ไม่พบความเสี่ยงทั้ง 9 ด้าน',GOOD],['found','พบความเสี่ยง 1 ด้านขึ้นไป',BAD],['partial','ยังตรวจไม่ครบ',GREY,1]]}]
};
export const DOMAINS=[['mobility','การเคลื่อนไหว','🚶'],['vision','การมองเห็น','👁️'],['oral','สุขภาพช่องปาก','🦷'],['cognition','ความคิดความจำ','🧠'],['adl','กิจวัตรประจำวัน','🛁'],['urinary','กลั้นปัสสาวะ','🚻'],['hearing','การได้ยิน','👂'],['nutrition','ขาดสารอาหาร','🍚'],['depression','ซึมเศร้า','💬']];
// One community: a result with fewer than 5 people (none included) is not numbered, or the group could guess who.
// Rows that add up to the total could give the number back by subtraction, so then the next smallest is only "5 or more".
// Grey rows (not finished, no reference) are about the check, not a person's health, and keep their number.
const FEW='น้อยกว่า 5 คน',MORE='5 คนขึ้นไป';
function hideFew(rows,sums){
 const closed=r=>r.open?r:r.n<5?{...r,n:null,percent:null,text:FEW}:r;
 const out=rows.map(closed);
 if(sums){
  const few=rows.filter(r=>!r.open&&r.n<5),sum=few.reduce((a,r)=>a+r.n,0);
  if(sum&&(few.length===1||sum===few.length*4)){
   const next=rows.filter(r=>!r.open&&r.n>=5).sort((a,b)=>a.n-b.n)[0];
   if(next)out[rows.indexOf(next)]={...next,n:null,percent:null,text:MORE};
  }
 }
 return out;
}
export const hasResult=type=>Object.hasOwn(RESULTS,type);
// results.rows = [community_key, job, item, group, people]
export function resultModel(results,{type,community='',scope='ทุกชุมชน'}){
 if(!hasResult(type))throw new Error('งานนี้ยังไม่มีภาพผลคัดกรอง');
 const counts=new Map();
 for(const [key,job,item,group,n] of results.rows){
  if(job!==type||(community&&key!==community))continue;
  const at=counts.get(item)||{};at[group]=(at[group]||0)+Number(n);counts.set(item,at);
 }
 const get=(item,group='all')=>counts.get(item)?.[group]||0,target=get('target'),screened=get('screened');
 const sections=RESULTS[type].map(({item,title,icon,groups,note})=>{
  const all=counts.get(item)||{},total=Object.values(all).reduce((a,b)=>a+b,0),known=new Set(groups.map(g=>g[0]));
  const rows=groups.filter(g=>!g[3]||all[g[0]]).map(([key,label,color])=>({label,color,open:color===GREY,n:all[key]||0,percent:total?Math.round((all[key]||0)*1000/total)/10:null}));
  // A result wording added later still shows, so the groups always add up to the total.
  const other=Object.entries(all).reduce((sum,[key,n])=>sum+(known.has(key)?0:n),0);
  if(other)rows.push({label:'ผลอื่น',color:GREY,n:other,percent:Math.round(other*1000/total)/10});
  return {item,title,icon,note,total,rows:community?hideFew(rows,true):rows};
 });
 if(type==='elderly9'){
  const rows=DOMAINS.map(([code,label,emoji])=>{
   const n=get(code,'observation'),checked=n+get(code,'normal');
   return {label,emoji,color:KNOWN,n,percent:checked?Math.round(n*1000/checked)/10:null};
  });
  // Hide first, then sort: hidden rows keep a fixed order that says nothing about their size.
  const shown=(community?hideFew(rows,false):rows).sort((a,b)=>(b.percent??-1)-(a.percent??-1));
  sections.push({item:'domains',title:'พบความเสี่ยงรายด้าน',icon:2,note:'1 คนพบได้มากกว่า 1 ด้าน · ร้อยละของผู้ที่ตรวจด้านนั้น',rows:shown});
 }
 const when=results.counted_at;
 return {style:'result',scope,title:JOBS[type].name.replace(/^คัดกรอง/,'ผลคัดกรอง'),about:JOBS[type].about,head:JOBS[type].head,icon:JOBS[type].icon,color:JOBS[type].color,soft:JOBS[type].soft,
  period:`${thaiDay(results.period_start)} - ${thaiDay(results.period_end)}`,asOf:thaiTime(when),limited:results.period_start<'2026-10-01'&&type!=='ncd',target,screened,sections,hidden:sections.some(x=>x.rows.some(r=>r.text))};
}

export function pictureModel(data,{type,community='',style='rank'}){
 if(!canPicture(type))throw new Error('รายงานนี้ยังทำเป็นภาพไม่ได้');
 const followup=isFollowupReport(type),selected=(data.communities||[]).find(r=>r.key===community);
 if(community&&!selected)throw new Error('ไม่พบชุมชนที่เลือก');
 const partial=data.period_start<'2026-10-01';
 const base={scope:selected?selected.community:'ทุกชุมชน',followup,
  period:`${thaiDay(data.period_start)} - ${thaiDay(data.period_end)}`,
  asOf:thaiTime(data.targets_counted_at)};
 // Same limit the page states: Cloud holds no child or elderly results before 1 Oct 2026.
 const limited=keys=>partial&&keys.some(key=>['elderly9','child_development','growth'].includes(key));
 const job=key=>{const t=reportTable(data,key,community).total;return {key,...JOBS[key],target:t[1],done:t[2],partial:t[3],left:t[5],percent:t[6]};};
 if(style==='overview'&&!followup)return {...base,style,title:'สรุปงานคัดกรอง',jobs:OVERVIEW.map(job),limited:limited(OVERVIEW)};
 const own={title:JOBS[type].name,about:JOBS[type].about,head:JOBS[type].head,icon:JOBS[type].icon,limited:limited([type])};
 if(community)return {...base,...own,style:'one',jobs:[job(type)]};
 const rows=reportTable(data,type).rows.map(r=>({name:short(r[0]),target:r[1],done:r[2],left:r[5],percent:r[6]}))
  .sort((a,b)=>(b.percent??-1)-(a.percent??-1)||(b.done??0)-(a.done??0)||a.name.localeCompare(b.name,'th'));
 let rank=0,last;
 rows.forEach((r,i)=>{if(r.percent==null){r.rank=null;return;}if(r.percent!==last){rank=i+1;last=r.percent;}r.rank=rank;});
 return {...base,...own,style:'rank',job:job(type),rows};
}

function kit(c,sprite){
 const box=(x,y,w,h,r,fill)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();};
 const card=(x,y,w,h,r,fill='#fff')=>{c.save();c.shadowColor='rgba(28,43,74,.14)';c.shadowBlur=26;c.shadowOffsetY=8;box(x,y,w,h,r,fill);c.restore();};
 // Shrinks long Thai text instead of cutting it. The start point is worked out here because
 // iPhone ignores textAlign center and right for Thai text on a canvas.
 const text=(s,x,y,size,{color=INK,weight=700,align='left',max=0}={})=>{
  s=String(s);c.textAlign='left';c.textBaseline='alphabetic';c.fillStyle=color;
  do c.font=`${weight} ${size}px ${FONT}`;while(max&&c.measureText(s).width>max&&--size>16);
  const w=c.measureText(s).width;c.fillText(s,align==='center'?x-w/2:align==='right'?x-w:x,y);return w;
 };
 const drop=(x,y,size)=>{
  const cx=x+size/2,g=c.createLinearGradient(x,y,x+size,y+size);g.addColorStop(0,'#ff7a85');g.addColorStop(1,'#d3123a');
  c.beginPath();c.moveTo(cx,y+size*.06);c.bezierCurveTo(cx+size*.12,y+size*.3,cx+size*.33,y+size*.42,cx+size*.33,y+size*.63);
  c.arc(cx,y+size*.63,size*.33,0,Math.PI);c.bezierCurveTo(cx-size*.33,y+size*.42,cx-size*.12,y+size*.3,cx,y+size*.06);c.fillStyle=g;c.fill();
  c.beginPath();c.ellipse(cx-size*.13,y+size*.6,size*.06,size*.13,.35,0,Math.PI*2);c.fillStyle='rgba(255,255,255,.75)';c.fill();
 };
 const icon=(i,x,y,size)=>{if(i==='drop')return drop(x,y,size);if(sprite)c.drawImage(sprite,i*sprite.width/8,0,sprite.width/8,sprite.height,x,y,size,size*sprite.height/(sprite.width/8));};
 const ring=(x,y,r,line,p,color,track)=>{
  c.lineWidth=line;c.lineCap='round';c.strokeStyle=track;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
  if(p>0){c.strokeStyle=color;c.beginPath();c.arc(x,y,r,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(p,100)/100);c.stroke();}
 };
 // Cut to the track's shape, so 1% and 10% do not end up as the same round dot.
 const bar=(x,y,w,h,p,color,track)=>{box(x,y,w,h,h/2,track);if(p>0){const v=Math.max(5,w*Math.min(p,100)/100);c.save();c.beginPath();c.roundRect(x,y,w,h,h/2);c.clip();box(x,y,v,h,[0,h/2,h/2,0].map(r=>Math.min(r,v/2)),color);c.restore();}};
 return {box,card,text,icon,ring,bar};
}
function header(c,k,m){
 const g=c.createLinearGradient(0,0,W,330);(m.head||['#0a8f94','#1b7fd6','#6a5cf0']).forEach((v,i)=>g.addColorStop([0,.6,1][i],v));
 c.fillStyle=g;c.fillRect(0,0,W,330);
 c.fillStyle='rgba(255,255,255,.12)';for(const [x,y,r] of [[90,20,120],[700,330,90],[1010,40,170]]){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
 k.text('พระบาท พลัส'+(m.about?' · '+m.about:''),60,76,32,{color:'#fff',weight:700,max:730});
 k.text(m.title,60,154,64,{color:'#fff',weight:800,max:720});
 k.text(m.scope,60,212,40,{color:'#fff3b0',weight:800,max:720});
 k.text(m.period,60,262,30,{color:'#fff',weight:600,max:720});
 k.box(820,42,210,210,105,'#fff');k.icon(m.icon??1,840,62,170);
}
function footer(k,m,y){
 if(m.hidden)k.text('"น้อยกว่า 5 คน" รวมกรณีไม่มีเลย บางช่องไม่ระบุจำนวนเพื่อไม่ให้รู้ว่าเป็นใคร',W/2,y+72,24,{color:MUTED,weight:500,align:'center',max:960});
 k.text(`ข้อมูล ณ ${m.asOf} น.`,W/2,y,26,{color:MUTED,weight:700,align:'center'});
 if(m.limited)k.text('ผลงานเด็กและผู้สูงอายุก่อน 1 ต.ค. 2569 ไม่มีในระบบ ยอดนี้จึงยังไม่ครบช่วง',W/2,y-36,25,{color:'#b4232f',weight:700,align:'center',max:960});
 k.text(m.foot||(m.style==='result'?'ผลคัดกรองเบื้องต้น ใช้ผลครั้งล่าสุดของแต่ละคน ไม่ใช่การวินิจฉัยโรค':m.followup?'นับเฉพาะผู้ที่ยังอยู่ในรายการติดตามของระบบ':'ผลงานในช่วงวันที่เลือก เทียบเป้าหมายปัจจุบัน ไม่ใช่ KPI HDC ทางการ'),W/2,y+38,24,{color:MUTED,weight:500,align:'center',max:960});
}
function drawOverview(c,k,m){
 const one=m.jobs.length===1;
 m.jobs.forEach((j,i)=>{
  const w=one?960:465,x=60+(i%2)*495,y=290+Math.floor(i/2)*560;
  k.card(x,y,w,530,40);k.box(x,y,w,122,[40,40,0,0],j.soft);
  k.icon(j.icon,x+22,y+14,94);k.text(j.name,x+130,y+76,34,{color:j.color,weight:800,max:w-150});
  const cx=x+w/2;k.ring(cx,y+262,98,28,j.percent??0,j.color,j.soft);
  k.text(pct(j.percent),cx,y+278,46,{weight:800,align:'center',max:136});
  if(j.target==null||j.target===0){k.text(j.target===0?'ไม่มีเป้าหมายในช่วงนี้':'ยังไม่มีข้อมูล',cx,y+440,30,{color:MUTED,align:'center'});return;}
  k.text(`ทำแล้ว ${num(j.done)} จาก ${num(j.target)} คน`,cx,y+424,31,{align:'center',max:w-40});
  k.box(cx-165,y+448,330,56,28,j.left?j.color:'#12a150');
  k.text(j.left?`เหลืออีก ${num(j.left)} คน`:'ครบแล้ว',cx,y+486,30,{color:'#fff',weight:800,align:'center',max:300});
 });
}
function drawRank(c,k,m){
 const j=m.job;
 k.card(60,290,960,270,40);
 k.ring(205,425,88,28,j.percent??0,j.color,j.soft);k.text(pct(j.percent),205,440,42,{weight:800,align:'center',max:122});
 [['เป้าหมาย',j.target,INK],['ทำแล้ว',j.done,'#0b7a3c'],['เหลืออีก',j.left,'#c9283f']].forEach(([label,v,color],i)=>{
  const x=345+i*158;k.text(label,x,385,28,{color:MUTED,weight:700});k.text(v==null?'—':num(v),x,446,50,{color,weight:800,max:132});k.text('คน',x,486,26,{color:MUTED,weight:600});
 });
 k.box(828,335,170,170,85,j.soft);k.icon(j.icon,848,355,130);
 const top=600,h=88;k.card(60,top,960,m.rows.length*h+32,36);
 m.rows.forEach((r,i)=>{
  const y=top+16+i*h,l=level(r.target?r.done*100/r.target:null),mid=y+h/2;
  if(i%2)k.box(72,y,936,h,18,'#f5f8ff');
  k.box(88,mid-26,52,52,26,r.rank==null?'#c3cbd9':['#f2b705','#8fa3b8','#cd7f42'][r.rank-1]||'#e3eaf6');
  k.text(r.rank==null?'-':num(r.rank),114,mid+10,28,{align:'center',weight:800,color:r.rank>3?INK:r.rank===1?'#4a3500':'#fff'});
  k.text(r.name,162,mid+11,32,{weight:700,max:268});
  if(r.percent==null){k.text(r.target==null?'ยังไม่มีข้อมูล':'ไม่มีเป้าหมาย',446,mid+10,27,{color:MUTED,weight:600});return;}
  k.bar(446,mid-15,262,30,r.percent,l.color,'#e6ecf6');
  k.text(pct(r.percent),832,mid+11,32,{align:'right',weight:800});
  k.text(r.left?`เหลือ ${num(r.left)}`:'ครบแล้ว',994,mid+10,27,{align:'right',weight:700,color:r.left?MUTED:'#0b7a3c',max:150});
 });
 const y=top+m.rows.length*h+80;LEVELS.forEach((l,i)=>{const x=80+i*238;k.box(x,y-22,26,26,13,l.color);k.text(l.label,x+36,y,26,{color:l.ink,weight:800,max:190});k.text(l.range,x+36,y+30,22,{color:MUTED,weight:600,max:196});});
}
const PERSON=78;
function drawPeople(c,k,m){
 k.card(60,290,960,270,40);
 k.ring(205,425,88,28,m.percent,m.color,m.soft);k.text(pct(m.percent),205,440,42,{weight:800,align:'center',max:122});
 [['เป้าหมาย',m.target,INK],['ทำแล้ว',m.done,'#0b7a3c'],['เหลืออีก',m.target-m.done,'#c9283f']].forEach(([label,v,color],i)=>{
  const x=345+i*158;k.text(label,x,385,28,{color:MUTED,weight:700});k.text(num(v),x,446,50,{color,weight:800,max:140});k.text('งาน',x,486,26,{color:MUTED,weight:600});
 });
 k.box(828,335,170,170,85,m.soft);k.icon(m.icon,848,355,130);
 m.levels.forEach((l,i)=>{
  const x=60+(i%2)*490,y=590+Math.floor(i/2)*118;k.box(x,y,470,100,26,l.soft);k.box(x,y+18,10,64,5,l.color);
  k.text(l.mark+' '+l.label,x+30,y+46,32,{color:l.ink,weight:800,max:270});k.text(l.range,x+30,y+80,24,{color:MUTED,weight:600});
  k.text(num(l.count)+' คน',x+446,y+64,40,{align:'right',color:l.ink,weight:800,max:140});
 });
 if(!m.rows.length)return;
 const top=850;k.card(60,top,960,m.rows.length*PERSON+32,36);
 m.rows.forEach((r,i)=>{
  const y=top+16+i*PERSON,mid=y+PERSON/2,l=r.level;
  if(i%2)k.box(72,y,936,PERSON,18,'#f5f8ff');
  k.text(l.mark,108,mid+10,26,{align:'center',color:l.color});
  // Without a chosen community two people can share a name, so the community is written under it.
  if(m.showCommunity){k.text(r.name,134,mid,29,{max:330});k.text(short(r.community),134,mid+26,21,{color:MUTED,weight:600,max:330});}else k.text(r.name,134,mid+10,30,{max:330});
  k.bar(480,mid-13,200,26,r.share,l.color,'#e6ecf6');
  k.text(pct(Math.round(r.share*10)/10),806,mid+10,30,{align:'right',weight:800,color:l.ink});
  k.text(`${num(r.complete)}/${num(r.target)}`,996,mid+10,27,{align:'right',weight:700,color:MUTED,max:170});
 });
 // Volunteers who already pass are counted, not named: the rows above are the ones to help.
 if(m.passed){const y=top+m.rows.length*PERSON+56,pass=LEVELS.at(-1);k.box(60,y,960,76,26,pass.soft);k.text(`${pass.mark} อสม. อีก ${num(m.passed)} คนผ่านเป้าแล้ว ขอบคุณทุกคน`,W/2,y+49,31,{align:'center',weight:800,color:pass.ink,max:900});}
}
export function peopleModel({job='',rows,all,names=true,filter=null,passed=0,scope,periodStart,countedAt}){
 const look=job?JOBS[job]:{name:'รวมทุกงานคัดกรอง',icon:1,color:'#1b7fd6',soft:'#e4f0ff'},used=names&&!passed?rows:all,sum=key=>used.reduce((n,r)=>n+r[key],0),target=sum('target'),done=sum('complete');
 const day=new Date(countedAt).toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'}),child=['growth','child_development'].includes(job);
 return {style:'people',title:look.name,about:'ผลงาน อสม.',head:look.head,icon:look.icon,color:look.color,soft:look.soft,scope:scope+(filter?` · เฉพาะ${filter.label}`:passed&&names?' · คนที่ยังไม่ถึงเป้า':''),
  period:child?'รอบไตรมาสปัจจุบัน':`${thaiDay(periodStart)} - ${thaiDay(day)}`,asOf:thaiTime(countedAt),target,done,percent:target?Math.round(done*1000/target)/10:0,
  levels:LEVELS.map(l=>({...l,count:all.filter(r=>r.level.key===l.key).length})),rows:names?rows:[],passed:names?passed:0,showCommunity:new Set(rows.map(r=>r.community)).size>1,
  foot:child?'เกณฑ์ภาคสนามไตรมาสนี้ เฉพาะบ้านที่มี อสม. ไม่ใช่ KPI HDC ทางการ':!job?'งานเด็กใช้เกณฑ์ภาคสนามไตรมาสนี้ เฉพาะบ้านที่มี อสม. ไม่ใช่ KPI HDC ทางการ':'เฉพาะงานในบ้านที่มี อสม. รับผิดชอบ ไม่ใช่ KPI HDC ทางการ'};
}
const ROW=70,sectionHeight=s=>118+s.rows.length*ROW+(s.note?44:0)+16;
function drawResult(c,k,m){
 k.card(60,290,960,150,40);k.box(84,309,112,112,56,m.soft);k.icon(m.icon,96,321,88);
 k.text('มีผลคัดกรองแล้ว',226,350,28,{color:MUTED});
 const w=k.text(num(m.screened),226,408,54,{weight:800,color:m.color});k.text(`คน จากเป้าหมาย ${num(m.target)} คน`,244+w,406,30,{max:740-w});
 let y=470;
 for(const s of m.sections){
  const h=sectionHeight(s);k.card(60,y,960,h,36);
  k.icon(s.icon,84,y+20,70);k.text(s.title,172,y+68,38,{weight:800,color:m.color,max:s.total==null?820:560});
  if(s.total!=null)k.text(`${num(s.total)} คน`,990,y+68,32,{align:'right',weight:800});
  if(s.total===0)k.text('ยังไม่มีข้อมูลในช่วงนี้',540,y+118+s.rows.length*ROW/2+8,30,{color:MUTED,align:'center'});
  else s.rows.forEach((r,i)=>{
   const mid=y+106+i*ROW+ROW/2;
   if(i%2===0)k.box(76,mid-ROW/2,928,ROW,18,'#f5f8ff');
   if(r.emoji)k.text(r.emoji,92,mid+13,36,{weight:400});else k.box(98,mid-14,28,28,14,r.color);
   k.text(r.label,150,mid+11,31,{max:350});
   if(r.n==null){k.text(r.text,986,mid+11,28,{align:'right',color:MUTED});return;}
   k.bar(516,mid-13,200,26,r.percent??0,r.color,'#e6ecf6');
   k.text(pct(r.percent),842,mid+11,31,{align:'right',weight:800,max:118});
   k.text(`${num(r.n)} คน`,986,mid+11,30,{align:'right',weight:700,color:r.n?INK:MUTED,max:134});
  });
  if(s.note)k.text(s.note,96,y+118+s.rows.length*ROW+22,25,{color:MUTED,weight:500,max:890});
  y+=h+26;
 }
}
export function drawPicture(model,sprite=null){
 const rows=Math.ceil((model.jobs?.length||0)/2);
 const height=model.style==='people'?(model.rows.length?850+model.rows.length*PERSON+32+(model.passed?100:0):808)+170:model.style==='result'?470+model.sections.reduce((n,s)=>n+sectionHeight(s)+26,0)+(model.hidden?184:150):model.jobs?290+rows*560+130:600+model.rows.length*88+250;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=height;
 const c=canvas.getContext('2d'),k=kit(c,sprite);
 c.fillStyle='#eaf3ff';c.fillRect(0,0,W,height);header(c,k,model);
 (model.style==='people'?drawPeople:model.style==='result'?drawResult:model.jobs?drawOverview:drawRank)(c,k,model);footer(k,model,height-(model.hidden?106:72));
 return canvas;
}
let sprite=null;
function loadSprite(){
 return sprite?Promise.resolve(sprite):new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(sprite=i);i.onerror=()=>resolve(null);i.src=new URL('./today-icons-3d.webp',import.meta.url).href;});
}
export async function makePicture(data,options){
 return picture(options.results?resultModel(options.results,options):pictureModel(data,options));
}
export const makePeoplePicture=options=>picture(peopleModel(options));
async function picture(model){
 const canvas=drawPicture(model,await loadSprite());
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw new Error('สร้างภาพไม่สำเร็จ');
 // The page's content policy allows data: pictures, not blob:.
 const url=canvas.toDataURL('image/png');
 return {model,blob,url,alt:describe(model)};
}
export function describe(m){
 if(m.style==='people')return `ผลงาน อสม. ${m.title} ${m.scope} ทำแล้ว ${num(m.done)} จาก ${num(m.target)} งาน (${pct(m.percent)}) · ${m.levels.map(l=>`${l.label} ${num(l.count)} คน`).join(', ')}`;
 if(m.style==='result')return `${m.title} ${m.scope} ${m.period} · มีผลแล้ว ${num(m.screened)} จาก ${num(m.target)} คน · `+m.sections.map(s=>`${s.title}: ${s.rows.map(r=>`${r.label} ${r.text||num(r.n)+' คน'}`).join(', ')}`).join(' · ');
 const line=j=>`${j.name} ${j.target==null?'ยังไม่มีข้อมูล':`ทำแล้ว ${num(j.done)} จาก ${num(j.target)} คน (${pct(j.percent)}) เหลือ ${num(j.left)} คน`}`;
 return `${m.title} ${m.scope} ${m.period} · ${(m.jobs||[m.job]).map(line).join(' · ')}`;
}
