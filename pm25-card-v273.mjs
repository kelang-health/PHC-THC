// Dust (PM2.5) card at the top of the overview. The phone reads public data directly, so nothing goes through Supabase.
// Ground station of the Pollution Control Department in ต.พระบาท first. When it is missing or old, the backups are asked together:
// the GISTDA estimate, then the Open-Meteo (CAMS) model. Only the fixed point of the sub-district is sent, never the user's place.
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=2.0.311';
import {getSharedSupabase} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';

export const AIR4THAI='https://air4thai.pcd.go.th/forweb/getAQI_JSON.php?stationID=37t';
export const GISTDA='https://pm25.gistda.or.th/rest/pred/getPm25byLocation?lat=18.28&lng=99.50';
export const OPENMETEO='https://air-quality-api.open-meteo.com/v1/air-quality?latitude=18.28&longitude=99.50&hourly=pm2_5&timezone=Asia%2FBangkok&past_days=1&forecast_days=1';
const KEEP=30*60000,OLD=3*3600000,SAVED='phc.pm25.v273';
// Thai 24-hour PM2.5 levels (Pollution Control Department, 2023).
export const LEVELS=[
 {max:15,range:'0–15',name:'ดีมาก',icon:'😊',bg:'#d6ecff',edge:'#1976c9',advice:'ทำกิจกรรมกลางแจ้งได้ตามปกติ'},
 {max:25,range:'15.1–25',name:'ดี',icon:'🙂',bg:'#daf2dc',edge:'#2e8b45',advice:'ทำกิจกรรมได้ตามปกติ กลุ่มเสี่ยงสังเกตอาการ'},
 {max:37.5,range:'25.1–37.5',name:'ปานกลาง',icon:'😐',bg:'#fff3bf',edge:'#d5a800',advice:'กลุ่มเสี่ยงลดกิจกรรมกลางแจ้งที่นาน และสังเกตอาการ'},
 {max:75,range:'37.6–75',name:'เริ่มมีผลต่อสุขภาพ',icon:'😷',bg:'#ffe0c2',edge:'#e06a00',advice:'สวมหน้ากากกันฝุ่น เยี่ยมและเตือนกลุ่มเสี่ยง'},
 {max:Infinity,range:'มากกว่า 75',name:'มีผลต่อสุขภาพ',icon:'🚨',bg:'#ffd6d1',edge:'#c62d1f',advice:'งดกิจกรรมกลางแจ้ง สวมหน้ากาก แจ้งกลุ่มเสี่ยง'}];
export const level=value=>LEVELS.find(l=>Math.round(value*10)/10<=l.max);

// Both sources give Thai wall-clock time; GISTDA marks it "Z" although it is not UTC.
const reading=(value,thaiTime,source,now)=>{
 const v=Number(value),at=Date.parse(thaiTime+'+07:00');
 if(value===null||value===''||!Number.isFinite(v)||v<0||!Number.isFinite(at)||now-at>OLD||at-now>3600000)return null;
 return {value:Math.round(v*10)/10,at,source};
};
export function fromAir4Thai(j,now){
 const last=j?.AQILast;
 return reading(last?.PM25?.value,`${last?.date}T${last?.time}:00`,'สถานีอุตุนิยมวิทยาลำปาง · กรมควบคุมมลพิษ',now);
}
export function fromGistda(j,now){
 const [value,time]=j?.data?.pm25||[];
 return reading(value??null,String(time).replace(/(\.\d+)?Z$/,''),'ค่าประมาณ ต.พระบาท · GISTDA',now);
}
// The levels are for a 24-hour average, so the hourly model figures are averaged. Too few hours give no figure.
export function fromOpenMeteo(j,now){
 const past=(j?.hourly?.time||[]).map((t,i)=>[t,j.hourly.pm2_5?.[i]]).filter(([t,v])=>Date.parse(t+':00+07:00')<=now&&typeof v==='number'&&v>=0).slice(-24);
 if(past.length<18||now-Date.parse(past[0][0]+':00+07:00')>27*3600000)return null;
 return reading(past.reduce((sum,[,v])=>sum+v,0)/past.length,past.at(-1)[0]+':00','ค่าประมาณจากแบบจำลอง พื้นที่กว้างรอบลำปาง เฉลี่ย 24 ชม. · Open-Meteo.com (CAMS)',now);
}
export async function loadDust(get,now){
 const ask=async([url,parse])=>{try{return parse(await get(url),now);}catch{return null;}};
 const main=await ask([AIR4THAI,fromAir4Thai]);
 if(main)return main;
 // Asked at the same time so that the wait stays short; the order still decides which one is shown.
 const backup=(await Promise.all([[GISTDA,fromGistda],[OPENMETEO,fromOpenMeteo]].map(ask))).find(Boolean);
 return backup?{...backup,backup:true}:null;
}
// A failed round does not throw away an earlier reading that is still recent.
export const newest=(fresh,kept,now)=>fresh||(kept&&now-kept.at<=OLD?kept:null);
async function getJson(url){
 const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),8000);
 try{
  const r=await fetch(url,{signal:stop.signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error(r.status);
  return await r.json();
 }finally{clearTimeout(timer);}
}

export const css=`#pm25-card{margin:12px 0 0;border:2px solid var(--edge,#b9c6c3);border-radius:18px;background:var(--bg,#eef1f0);color:#1d2b28}
#pm25-card summary{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 14px;min-height:64px;cursor:pointer;list-style:none}
#pm25-card summary::-webkit-details-marker{display:none}#pm25-card summary:focus-visible{outline:3px solid #126f61;outline-offset:2px;border-radius:16px}
#pm25-card i{font-style:normal;font-size:2.4rem;line-height:1}#pm25-card b{display:block;font-size:1.15rem;line-height:1.4}#pm25-card span{display:block;font-size:.98rem;line-height:1.45}
#pm25-card strong{font-size:1.8rem;line-height:1.1;text-align:right}#pm25-card strong small{display:block;font-size:.75rem;font-weight:400}
#pm25-card div{padding:0 14px 12px;font-size:.92rem;line-height:1.5}#pm25-card ul{list-style:none;margin:0 0 8px;padding:0;display:grid;gap:4px}
#pm25-card li{padding:6px 10px;border-radius:10px;border-left:8px solid;background:#fff}#pm25-card p{margin:4px 0 0}
#service-booking>#pm25-card+#svc-entry{margin-top:0}#service-booking>#pm25-card{margin-bottom:12px}`;
const when=at=>new Date(at).toLocaleString('th-TH',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'})+' น.';
export function cardHtml(found){
 const l=found&&level(found.value);
 const head=l
  ?`<i aria-hidden="true">${l.icon}</i><span><b>ฝุ่น PM2.5 ${l.name}</b><span>${l.advice}</span></span><strong>${found.value}<small>มคก./ลบ.ม.${found.backup?'<br>ค่าประมาณ':''}</small></strong>`
  :'<i aria-hidden="true">❔</i><span><b>ฝุ่น PM2.5 ไม่มีข้อมูลล่าสุด</b><span>ลองแหล่งหลักและแหล่งสำรองแล้ว ยังไม่ได้ค่าในช่วง 3 ชั่วโมงนี้</span></span><strong>–</strong>';
 return `<summary>${head}</summary><div><ul>${LEVELS.map(x=>`<li style="border-color:${x.edge}"><b>${x.icon} ${x.range} ${x.name}</b>${x.advice}</li>`).join('')}</ul>`+
  `<p>${found?`${found.backup?'แหล่งหลักยังไม่มีข้อมูล จึงใช้แหล่งสำรอง · ':''}${found.source} · ข้อมูลเวลา ${when(found.at)}`:'จะลองใหม่เมื่อเปิดหน้านี้อีกครั้ง'}</p><p>คำแนะนำเบื้องต้น กลุ่มเสี่ยง ได้แก่ เด็กเล็ก หญิงตั้งครรภ์ ผู้สูงอายุ ผู้ป่วยโรคหัวใจและทางเดินหายใจ</p></div>`;
}
export function paint(card,found){
 const l=found&&level(found.value);
 card.style.setProperty('--bg',l?l.bg:'#eef1f0');card.style.setProperty('--edge',l?l.edge:'#b9c6c3');
 card.innerHTML=cardHtml(found);
}

async function start(){
 const host=document.getElementById('service-booking');if(!host)return;
 const client=await getSharedSupabase(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
 let signedIn=false,busy=false,tried=false,checked=0,found=null;
 const show=()=>{
  if(!signedIn)return;
  if(!document.getElementById('pm25-style')){const s=document.createElement('style');s.id='pm25-style';s.textContent=css;document.head.append(s);}
  let card=document.getElementById('pm25-card');
  if(!card){card=document.createElement('details');card.id='pm25-card';}
  if(host.firstChild!==card)host.prepend(card);
  paint(card,found&&Date.now()-found.at<=OLD?found:null);
 };
 const refresh=async()=>{
  if(!signedIn||busy||document.visibilityState==='hidden')return;
  if(Date.now()-checked<KEEP){if(!document.getElementById('pm25-card'))show();return;}
  busy=true;
  try{
   const fresh=await loadDust(getJson,Date.now());tried=true;
   found=newest(fresh,found,Date.now());
   // A failed read is retried on the next visit; a good one is kept for 30 minutes.
   if(fresh){checked=Date.now();try{localStorage.setItem(SAVED,JSON.stringify({checked,found}));}catch{}}
   show();
  }finally{busy=false;}
 };
 try{const saved=JSON.parse(localStorage.getItem(SAVED));if(saved?.found){({checked,found}=saved);tried=true;}}catch{}
 client.auth.onAuthStateChange((event,session)=>{
  signedIn=Boolean(session?.user);
  if(!signedIn){document.getElementById('pm25-card')?.remove();return;}
  // Outside the auth callback, and after other modules have cleared their part of the box.
  setTimeout(()=>{if(newest(null,found,Date.now()))show();refresh();},0);
 });
 document.addEventListener('visibilitychange',refresh);
 // A page left open still refreshes, and turns grey when the reading gets old.
 setInterval(()=>{if(tried)show();refresh();},5*60000);
 // The booking module clears this box when the account changes; put the card back.
 new MutationObserver(()=>{if(signedIn&&tried&&!document.getElementById('pm25-card'))show();}).observe(host,{childList:true});
}
if(typeof document!=='undefined')start().catch(error=>console.error('PM2.5 card unavailable',error));
