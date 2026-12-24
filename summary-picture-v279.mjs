// Colourful summary picture for LINE. Totals by community only: no names, no house, no contact.
import {reportTable,isFollowupReport} from './community-summary-core-v2228.mjs?v=2.0.238';

// icon = position in today-icons-3d.webp
const JOBS={
 ncd:{name:'คัดกรองเบาหวาน ความดัน',icon:3,color:'#e8437a',soft:'#ffe8f0'},
 elderly9:{name:'ผู้สูงอายุ 9 ด้าน',icon:4,color:'#7a4fe0',soft:'#efe9ff'},
 child_development:{name:'พัฒนาการเด็ก',icon:5,color:'#0d9f6e',soft:'#def8ec'},
 growth:{name:'น้ำหนัก ส่วนสูงเด็ก',icon:6,color:'#e2720b',soft:'#fff0dc'},
 followup_dtx:{name:'ติดตามน้ำตาลปลายนิ้ว',icon:3,color:'#1476d6',soft:'#e2f1ff'},
 followup_bp:{name:'ติดตามความดันที่บ้าน',icon:3,color:'#d13f4b',soft:'#ffe7e6'}
};
const OVERVIEW=['ncd','elderly9','child_development','growth'];
const FONT='"Noto Sans Thai","Sarabun","Leelawadee UI",Thonburi,Tahoma,system-ui,sans-serif';
const W=1080,INK='#1c2b4a',MUTED='#5c6b88';
const num=v=>Number(v||0).toLocaleString('th-TH');
const pct=v=>v==null?'—':v.toLocaleString('th-TH',{maximumFractionDigits:1})+'%';
export const canPicture=type=>Object.hasOwn(JOBS,type);
export function level(p){
 if(p==null)return {key:'none',color:'#9aa6ba',label:'ไม่มีเป้าหมาย'};
 if(p>=80)return {key:'good',color:'#12a150',label:'80% ขึ้นไป'};
 if(p>=50)return {key:'mid',color:'#f59e0b',label:'50 - 79.9%'};
 return {key:'low',color:'#ef4a5f',label:'ต่ำกว่า 50%'};
}
const thaiDay=v=>new Date(v+'T00:00:00Z').toLocaleDateString('th-TH',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const short=v=>String(v).replace(/^ชุมชน/,'').trim()||String(v);

export function pictureModel(data,{type,community='',style='rank'}){
 if(!canPicture(type))throw new Error('รายงานนี้ยังทำเป็นภาพไม่ได้');
 const followup=isFollowupReport(type),selected=(data.communities||[]).find(r=>r.key===community);
 if(community&&!selected)throw new Error('ไม่พบชุมชนที่เลือก');
 const partial=data.period_start<'2026-10-01';
 const base={scope:selected?selected.community:'ทุกชุมชน',followup,
  period:`${thaiDay(data.period_start)} - ${thaiDay(data.period_end)}`,
  asOf:new Date(data.targets_counted_at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})};
 // Same limit the page states: Cloud holds no child or elderly results before 1 Oct 2026.
 const limited=keys=>partial&&keys.some(key=>['elderly9','child_development','growth'].includes(key));
 const job=key=>{const t=reportTable(data,key,community).total;return {key,...JOBS[key],target:t[1],done:t[2],partial:t[3],left:t[5],percent:t[6]};};
 // Follow-up data holds one job and one community leaves nothing to compare, so each has one layout.
 if(followup&&community)return {...base,style:'overview',title:JOBS[type].name,jobs:[job(type)]};
 if(!followup&&(style==='overview'||community))return {...base,style:'overview',title:'สรุปงานคัดกรอง',limited:limited(OVERVIEW),jobs:OVERVIEW.map(job)};
 const rows=reportTable(data,type).rows.map(r=>({name:short(r[0]),target:r[1],done:r[2],left:r[5],percent:r[6]}))
  .sort((a,b)=>(b.percent??-1)-(a.percent??-1)||(b.done??0)-(a.done??0)||a.name.localeCompare(b.name,'th'));
 let rank=0,last;
 rows.forEach((r,i)=>{if(r.percent==null){r.rank=null;return;}if(r.percent!==last){rank=i+1;last=r.percent;}r.rank=rank;});
 return {...base,style:'rank',title:JOBS[type].name,limited:limited([type]),job:job(type),rows};
}

function kit(c,sprite){
 const box=(x,y,w,h,r,fill)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();};
 const card=(x,y,w,h,r,fill='#fff')=>{c.save();c.shadowColor='rgba(28,43,74,.14)';c.shadowBlur=26;c.shadowOffsetY=8;box(x,y,w,h,r,fill);c.restore();};
 // Shrinks long Thai text instead of cutting it.
 const text=(s,x,y,size,{color=INK,weight=700,align='left',max=0}={})=>{
  s=String(s);c.textAlign=align;c.textBaseline='alphabetic';c.fillStyle=color;
  do c.font=`${weight} ${size}px ${FONT}`;while(max&&c.measureText(s).width>max&&--size>16);
  c.fillText(s,x,y);return c.measureText(s).width;
 };
 const icon=(i,x,y,size)=>{if(sprite)c.drawImage(sprite,i*sprite.width/8,0,sprite.width/8,sprite.height,x,y,size,size*sprite.height/(sprite.width/8));};
 const ring=(x,y,r,line,p,color,track)=>{
  c.lineWidth=line;c.lineCap='round';c.strokeStyle=track;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
  if(p>0){c.strokeStyle=color;c.beginPath();c.arc(x,y,r,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(p,100)/100);c.stroke();}
 };
 const bar=(x,y,w,h,p,color,track)=>{box(x,y,w,h,h/2,track);if(p>0)box(x,y,Math.max(h,w*Math.min(p,100)/100),h,h/2,color);};
 return {box,card,text,icon,ring,bar};
}
function header(c,k,m){
 const g=c.createLinearGradient(0,0,W,330);g.addColorStop(0,'#0aa8a0');g.addColorStop(.55,'#1b8be0');g.addColorStop(1,'#6a5cf0');
 c.fillStyle=g;c.fillRect(0,0,W,330);
 c.fillStyle='rgba(255,255,255,.12)';for(const [x,y,r] of [[90,20,120],[700,330,90],[1010,40,170]]){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
 k.text('พระบาท พลัส',60,76,34,{color:'#fff',weight:700});
 k.text(m.title,60,154,64,{color:'#fff',weight:800,max:720});
 k.text(m.scope,60,212,40,{color:'#fff3b0',weight:800,max:720});
 k.text(m.period,60,262,30,{color:'#fff',weight:600,max:720});
 k.box(820,42,210,210,105,'#fff');k.icon(1,840,62,170);
}
function footer(k,m,y){
 k.text(`ข้อมูล ณ ${m.asOf} น.`,W/2,y,26,{color:MUTED,weight:700,align:'center'});
 if(m.limited)k.text('ผลงานเด็กและผู้สูงอายุก่อน 1 ต.ค. 2569 ไม่มีในระบบ ยอดนี้จึงยังไม่ครบช่วง',W/2,y-36,25,{color:'#b4232f',weight:700,align:'center',max:960});
 k.text(m.followup?'นับเฉพาะผู้ที่ยังอยู่ในรายการติดตามของระบบ':'ผลงานในช่วงวันที่เลือก เทียบเป้าหมายปัจจุบัน ไม่ใช่ KPI HDC ทางการ',W/2,y+38,24,{color:MUTED,weight:500,align:'center',max:960});
}
function drawOverview(c,k,m){
 const one=m.jobs.length===1;
 m.jobs.forEach((j,i)=>{
  const w=one?960:465,x=60+(i%2)*495,y=290+Math.floor(i/2)*560;
  k.card(x,y,w,530,40);k.box(x,y,w,122,[40,40,0,0],j.soft);
  k.icon(j.icon,x+22,y+14,94);k.text(j.name,x+130,y+76,34,{color:j.color,weight:800,max:w-150});
  const cx=x+w/2;k.ring(cx,y+262,98,28,j.percent??0,j.color,j.soft);
  k.text(pct(j.percent),cx,y+278,46,{weight:800,align:'center',max:150});
  if(j.target==null||j.target===0){k.text(j.target===0?'ไม่มีเป้าหมายในช่วงนี้':'ยังไม่มีข้อมูล',cx,y+440,30,{color:MUTED,align:'center'});return;}
  k.text(`ทำแล้ว ${num(j.done)} จาก ${num(j.target)} คน`,cx,y+424,31,{align:'center',max:w-40});
  k.box(cx-165,y+448,330,56,28,j.left?j.color:'#12a150');
  k.text(j.left?`เหลืออีก ${num(j.left)} คน`:'ครบแล้ว',cx,y+486,30,{color:'#fff',weight:800,align:'center',max:300});
 });
}
function drawRank(c,k,m){
 const j=m.job;
 k.card(60,290,960,270,40);
 k.ring(205,425,88,28,j.percent??0,j.color,j.soft);k.text(pct(j.percent),205,440,42,{weight:800,align:'center',max:138});
 [['เป้าหมาย',j.target,INK],['ทำแล้ว',j.done,'#0b7a3c'],['เหลืออีก',j.left,'#c9283f']].forEach(([label,v,color],i)=>{
  const x=345+i*158;k.text(label,x,385,28,{color:MUTED,weight:700});k.text(v==null?'—':num(v),x,446,50,{color,weight:800,max:146});k.text('คน',x,486,26,{color:MUTED,weight:600});
 });
 k.box(828,335,170,170,85,j.soft);k.icon(j.icon,848,355,130);
 const top=600,h=88;k.card(60,top,960,m.rows.length*h+32,36);
 m.rows.forEach((r,i)=>{
  const y=top+16+i*h,l=level(r.percent),mid=y+h/2;
  if(i%2)k.box(72,y,936,h,18,'#f5f8ff');
  k.box(88,mid-26,52,52,26,r.rank==null?'#c3cbd9':['#f2b705','#8fa3b8','#cd7f42'][r.rank-1]||'#e3eaf6');
  k.text(r.rank==null?'-':num(r.rank),114,mid+10,28,{align:'center',weight:800,color:r.rank>3?INK:r.rank===1?'#4a3500':'#fff'});
  k.text(r.name,162,mid+11,32,{weight:700,max:268});
  if(r.percent==null){k.text(r.target==null?'ยังไม่มีข้อมูล':'ไม่มีเป้าหมาย',446,mid+10,27,{color:MUTED,weight:600});return;}
  k.bar(446,mid-15,262,30,r.percent,l.color,'#e6ecf6');
  k.text(pct(r.percent),832,mid+11,32,{align:'right',weight:800});
  k.text(r.left?`เหลือ ${num(r.left)}`:'ครบแล้ว',994,mid+10,27,{align:'right',weight:700,color:r.left?MUTED:'#0b7a3c',max:150});
 });
 const y=top+m.rows.length*h+80;[90,60,20].map(level).forEach((l,i)=>{const x=150+i*285;k.box(x,y-24,30,30,15,l.color);k.text(l.label,x+42,y+2,27,{color:MUTED});});
}
export function drawPicture(model,sprite=null){
 const rows=Math.ceil((model.jobs?.length||0)/2);
 const height=model.style==='overview'?290+rows*560+130:600+model.rows.length*88+250;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=height;
 const c=canvas.getContext('2d'),k=kit(c,sprite);
 c.fillStyle='#eaf3ff';c.fillRect(0,0,W,height);header(c,k,model);
 (model.style==='overview'?drawOverview:drawRank)(c,k,model);footer(k,model,height-72);
 return canvas;
}
function loadSprite(){
 return new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src=new URL('./today-icons-3d.webp',import.meta.url).href;});
}
export async function makePicture(data,options){
 const model=pictureModel(data,options);
 const canvas=drawPicture(model,await loadSprite());
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw new Error('สร้างภาพไม่สำเร็จ');
 // The page's content policy allows data: pictures, not blob:.
 const url=canvas.toDataURL('image/png');
 return {model,blob,url,alt:describe(model)};
}
export function describe(m){
 const line=j=>`${j.name} ${j.target==null?'ยังไม่มีข้อมูล':`ทำแล้ว ${num(j.done)} จาก ${num(j.target)} คน (${pct(j.percent)}) เหลือ ${num(j.left)} คน`}`;
 return `${m.title} ${m.scope} ${m.period} · ${(m.jobs||[m.job]).map(line).join(' · ')}`;
}
