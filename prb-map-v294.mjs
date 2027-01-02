// Field map: which house first, and why. Urgency always comes before distance. The list beside the map holds every house,
// including those without a pin, and is all that is needed when the map or GPS does not work.
import {FLAGS,add,client,daysBetween,el,esc,fill,keyFor,me,nav,num,openSheet,rpc,say,scopeOf,scopeText,sharedCall,tag,TAGS,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.309';
import {loadBucket,myHouses,noPoint} from './prb-work-v294.mjs?v=2.0.309';
import {openHouse} from './prb-today-v294.mjs?v=2.0.309';
import {captureSmartGps,gpsPermissionState,showGpsPermissionHelp} from './smart-gps-v2136.mjs?v=2.0.138-gps-permission&p=2178';
const COLOR={urgent:'#b3261e',due:'#c25e00',unscreened:'#e0b400',done:'#1c7c4a',empty:'#7a8682',coord:'#6f4bb0',follow:'#1f5fa8'};
const SIGN={urgent:'!',due:'●',unscreened:'◐',done:'✓',empty:'○',coord:'⌖',follow:'↻'};
const NAME={urgent:'เร่งด่วน',due:'ครบหรือเลยกำหนด',unscreened:'คัดกรองไม่ครบ',done:'ครบแล้ว',empty:'บ้านว่าง',coord:'ตรวจพิกัด',follow:'มีเรื่องติดตาม / ยังไม่ทราบงานคัดกรอง'};
const FILTER=[['today','บ้านวันนี้',h=>h.urgent||h.overdue||h.today],['target','กลุ่มเป้าหมาย',h=>h.target||h.unscreened||h.other||h.urgent||h.overdue||h.today],['near','ใกล้ฉัน',()=>true],['nobody','ไม่มีผู้ดูแล',h=>!h.volunteer],['coord','พิกัดซ้ำหรือต้องตรวจ',h=>h.coord_issue||h.dup_point],['all','ทุกหลัง',()=>true]];
export const states=h=>[h.urgent&&'urgent',(h.overdue||h.today)&&'due',h.unscreened&&'unscreened',(h.coord_issue||h.dup_point)&&'coord',h.members===0&&'empty',h.members>0&&h.target&&h.unscreened===0&&!h.urgent&&!h.overdue&&!h.today&&!h.other&&'done',(h.other||(h.members!==0&&h.unscreened==null))&&'follow'].filter(Boolean);
const rank=h=>h.urgent?0:h.overdue?1:h.today?2:h.unscreened?3:h.other?4:h.coord_issue?5:6;
// Straight-line distance. Roads are longer, and the screen says so.
export const metres=(a,b)=>{const r=Math.PI/180,x=(b.longitude-a.longitude)*Math.cos((a.latitude+b.latitude)/2*r),y=b.latitude-a.latitude;return Math.sqrt(x*x+y*y)*r*6371000;};
export const visitOrder=(rows,from)=>[...rows].sort((a,b)=>rank(a)-rank(b)||(from?(noPoint(a)?1e9:metres(from,a))-(noPoint(b)?1e9:metres(from,b)):0)||String(a.house_no).localeCompare(String(b.house_no),'th',{numeric:true}));
const far=m=>m<950?`ประมาณ ${num(Math.max(10,Math.round(m/10)*10))} ม.`:`ประมาณ ${(m/1000).toLocaleString('th-TH',{maximumFractionDigits:1})} กม.`;
async function load(p,at){
 if(FLAGS.serverReady)return sharedCall(keyFor(p,at,'map'),()=>rpc('prb_field_map_v294',{p_scope:at.scope,p_owner_pid:at.pid}),60000);
 // Existing sources only: houses, urgent follow-ups and repeats due today. Screening per house is not known here.
 const houses=at.scope==='self'?await myHouses(p):((await sharedCall(keyFor(p,at,'cards'),()=>rpc('staff_household_cards_v2072',{p_community:null}),60000))||[]).filter(h=>at.scope!=='volunteer'||Number(h.volunteer_pid)===at.pid);
 const [u,t]=await Promise.all([loadBucket(p,at,'urgent',0),loadBucket(p,at,'today',0)]),place=x=>String(x.community||'')+'|'+String(x.house_no||''),same=new Map();for(const h of houses)same.set(place(h),(same.get(place(h))||0)+1);
 const n=(d,h)=>same.get(place(h))===1?d.rows.filter(r=>place(r)===place(h)).length:0,points=new Map(),at6=h=>noPoint(h)?null:Number(h.latitude).toFixed(6)+','+Number(h.longitude).toFixed(6);for(const h of houses){const k=at6(h);if(k)points.set(k,(points.get(k)||0)+1);}
 return {as_of:new Date().toISOString(),partial:true,houses:houses.map(h=>({id:h.id,house_no:h.house_no,moo:h.moo,community:h.community,latitude:h.latitude,longitude:h.longitude,members:h.member_count??null,volunteer:h.volunteer_pid!=null,urgent:n(u,h),today:n(t,h),overdue:null,unscreened:null,other:0,target:null,coord_issue:noPoint(h)?'missing':h.review_required?'review':null,dup_point:points.get(at6(h))>1}))};
}
let leaflet;
export function mapLibrary(){
 if(window.L?.map)return Promise.resolve(window.L);
 return leaflet??=new Promise((ok,no)=>{if(!document.querySelector('link[href*="leaflet@1.9.4"]')){const l=document.createElement('link');l.rel='stylesheet';l.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';document.head.append(l);}
  const s=document.createElement('script');s.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';s.onload=()=>window.L?.map?ok(window.L):no(Error('MAP'));s.onerror=()=>no(Error('MAP'));document.head.append(s);setTimeout(()=>no(Error('MAP')),12000);}).catch(e=>{leaflet=null;throw e;});
}
export async function openFieldMap(){
 const p=await me();if(!p)return;
 // Officers keep the existing map of every community.
 if(p.role==='admin'){if(nav('communities'))document.dispatchEvent(new Event('phc:open-community-map'));return;}
 const at=scopeOf(p);let map=null,layer=null,here=null,rows=[],kind='today',shown=20;
 const s=openSheet('แผนที่งาน',{note:'ขอบเขต: '+scopeText(p,at),onClose(){map?.remove();map=null;}});
 const info=el('p',{class:'prb-count',role:'status'}),chips=el('div',{class:'prb-chips',role:'group','aria-label':'เลือกบ้านที่แสดง'}),canvas=el('div',{class:'prb-map'}),hint=el('p',{class:'prb-note'}),list=el('div',{class:'prb-list'}),more=el('button',{type:'button',class:'prb-btn wide',text:'ดูเพิ่ม',hidden:true,onclick(){shown+=20;paintList();}});
 const legend=el('details',{class:'prb-card'},el('summary',{text:'ความหมายของสี'}),el('ul',{class:'prb-legend tall'},...Object.keys(NAME).map(k=>el('li',{},el('i',{class:'prb-dot',style:`background:${COLOR[k]};color:${k==='unscreened'?'#332a00':'#fff'}`,'aria-hidden':'true',text:SIGN[k]}),NAME[k]))),el('p',{text:'บ้านหนึ่งหลังมีได้หลายสถานะ หมุดใช้สีของสถานะที่เร่งด่วนที่สุด รายการด้านล่างบอกครบทุกสถานะ'}));
 add(s.body,chips,info,hint,canvas,legend,list,more);
 const pick=()=>visitOrder(rows.filter(FILTER.find(f=>f[0]===kind)[2]),here);
 function paintChips(){fill(chips,...FILTER.map(([k,t,f])=>el('button',{type:'button',class:'prb-btn','aria-pressed':String(k===kind),data:{filter:k},onclick:()=>choose(k)},k==='near'?t:`${t} ${num(rows.filter(f).length)}`)));}
 async function choose(k){kind=k;shown=20;paintChips();if(k==='near'&&!here)await locate();paint();}
 async function locate(){
  // Position is asked for only after this tap, stays on this phone and is not stored.
  hint.textContent='กำลังหาตำแหน่งของคุณ…';
  if(!navigator.geolocation){hint.textContent='เครื่องนี้หาตำแหน่งไม่ได้ จึงเรียงตามความเร่งด่วนและบ้านเลขที่';return;}
  if(await gpsPermissionState()==='denied'){hint.textContent='ยังไม่ได้อนุญาตตำแหน่ง จึงเรียงตามความเร่งด่วนและบ้านเลขที่ ใช้รายการด้านล่างทำงานต่อได้';showGpsPermissionHelp({onRetry:()=>choose('near')});return;}
  await new Promise(done=>{navigator.geolocation.getCurrentPosition(g=>{here={latitude:g.coords.latitude,longitude:g.coords.longitude,accuracy:g.coords.accuracy};hint.textContent=`ตำแหน่งคลาดเคลื่อนได้ราว ${num(Math.round(here.accuracy))} ม. · ระยะทางเป็นเส้นตรงโดยประมาณ ถนนจริงไกลกว่านี้ · งานเร่งด่วนยังอยู่ก่อนเสมอ`;done();},()=>{hint.textContent='หาตำแหน่งไม่ได้ จึงเรียงตามความเร่งด่วนและบ้านเลขที่ ใช้รายการด้านล่างทำงานต่อได้';done();},{enableHighAccuracy:true,timeout:12000,maximumAge:30000});});
 }
 function card(h){
  const st=states(h),names=[h.urgent&&`เร่งด่วน ${num(h.urgent)}`,h.overdue&&`เลยกำหนด ${num(h.overdue)}`,h.today&&`ครบกำหนดวันนี้ ${num(h.today)}`,h.unscreened&&`ยังไม่คัดกรอง ${num(h.unscreened)}`,h.other&&`ติดตามต่อ ${num(h.other)}`].filter(Boolean);
  return el('article',{class:'prb-task',data:{house:h.id}},el('div',{class:'prb-tags'},...st.map(k=>el('span',{class:'prb-tag',style:`background:#fff;border-color:${COLOR[k]};color:#123b33`},el('i',{class:'prb-dot small',style:`background:${COLOR[k]};color:${k==='unscreened'?'#332a00':'#fff'}`,'aria-hidden':'true',text:SIGN[k]}),k==='follow'?(h.other?'มีเรื่องติดตาม':'ยังไม่ทราบงานคัดกรอง'):NAME[k])),h.volunteer?null:tag('nobody')),
   el('strong',{text:'บ้าน '+(h.house_no||'ไม่ระบุ')}),el('span',{text:[h.moo&&'หมู่ '+h.moo,h.community].filter(Boolean).join(' · ')}),names.length?el('p',{text:names.join(' · ')}):null,
   h.coord_issue==='missing'?el('p',{text:'ไม่มีพิกัด จึงไม่อยู่บนแผนที่'}):h.coord_issue==='review'?el('p',{text:'พิกัดต้องตรวจ อาจคลาดเคลื่อน'}):null,h.dup_point?el('p',{text:'จุดเดียวกับบ้านอื่น ควรตรวจ'}):null,here&&!noPoint(h)?el('p',{text:far(metres(here,h))+' (เส้นตรง)'}):null,
   el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn main',text:'เปิดบ้านนี้',onclick:()=>openHouse(h.id)}),noPoint(h)||h.coord_issue?el('button',{type:'button',class:'prb-btn',text:'ปักหมุด / ตรวจพิกัด',onclick:()=>document.dispatchEvent(new CustomEvent('phc:open-field-house',{detail:{houseId:h.id}}))}):null,
    noPoint(h)?null:el('a',{class:'prb-btn',href:`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(h.latitude+','+h.longitude)}`,target:'_blank',rel:'noopener noreferrer',text:'นำทาง'})));
 }
 function paintList(){const r=pick();fill(list,...(r.length?r.slice(0,shown).map(card):[say('empty',kind==='today'?'วันนี้ไม่มีบ้านที่มีงานเร่งด่วนหรือครบกำหนด เลือก “กลุ่มเป้าหมาย” เพื่อดูงานคัดกรอง':'ไม่มีบ้านในกลุ่มนี้')]));more.hidden=r.length<=shown;}
 function paint(){
  const r=pick(),pins=r.filter(h=>!noPoint(h));info.textContent=`${num(r.length)} หลัง · อยู่บนแผนที่ ${num(pins.length)} · ไม่มีพิกัด ${num(r.length-pins.length)}`;paintList();
  if(!map||!layer)return;layer.clearLayers();
  for(const h of pins){const k=states(h)[0]||'follow';window.L.marker([h.latitude,h.longitude],{keyboard:true,alt:`บ้าน ${h.house_no} ${NAME[k]}`,icon:window.L.divIcon({className:'',iconSize:[34,34],html:`<i class="prb-dot pin" style="background:${COLOR[k]};color:${k==='unscreened'?'#332a00':'#fff'}">${SIGN[k]}</i>`})}).on('click',()=>{const old=list.querySelector('.picked');old?.classList.remove('picked');const i=r.indexOf(h);if(i>=shown){shown=i+1;paintList();}const c=list.querySelector(`[data-house="${CSS.escape(String(h.id))}"]`);c?.classList.add('picked');c?.scrollIntoView({block:'center'});c?.querySelector('button')?.focus({preventScroll:true});}).addTo(layer);}
  const all=pins.map(h=>[h.latitude,h.longitude]);if(here)all.push([here.latitude,here.longitude]);if(here)window.L.circleMarker([here.latitude,here.longitude],{radius:8,color:'#fff',weight:3,fillColor:'#123b33',fillOpacity:1}).addTo(layer);if(all.length)map.fitBounds(all,{padding:[30,30],maxZoom:17});
 }
 async function run(){
  fill(list,say('wait','กำลังโหลดบ้าน…'));hint.textContent='เรียงตามความเร่งด่วนก่อนเสมอ';
  try{const d=await load(p,at);if(!s.open)return;rows=d.houses||[];if(d.partial)hint.textContent='ยังไม่รวมงานเลยกำหนดและงานคัดกรองรายบ้าน รอเปิดใช้ส่วนฐานข้อมูล บ้านที่ไม่มีสัญลักษณ์งานไม่ได้แปลว่าครบแล้ว';paintChips();paint();}
  catch(e){if(s.open)fill(list,say('bad',troubleText(e),run));return;}
  try{const L=await mapLibrary();if(!s.open)return;map=L.map(canvas,{zoomAnimation:false}).setView([18.27,99.51],14);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);layer=L.layerGroup().addTo(map);paint();}
  catch{if(s.open)canvas.replaceWith(el('p',{class:'prb-note warn',text:'โหลดแผนที่ไม่ได้ในขณะนี้ ใช้รายการบ้านด้านล่างทำงานต่อได้ครบทุกหลัง'}));}
 }
 run();
}
