// First page: what to do today, and the list behind every number.
import {box,refreshBox} from './prb-appt-v308.mjs?v=2.0.310';
import {box as frailBox,on as frailOn,refreshBox as refreshFrail} from './prb-frail-v310.mjs?v=2.0.310';
import {FLAGS,TAGS,add,canManage,client,closeSheets,dayText,dueText,el,esc,fill,hasOwnWork,known,me,nav,num,openSheet,refreshWork,rpc,say,scopeOf,scopeText,share,tag,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.310';
import {PAGE,countRows,countText,isWatch,loadBucket,loadToday,myHouses,noPoint,repeatIsWholeCommunity} from './prb-work-v294.mjs?v=2.0.310';
import {bindPortalActivation,isPortalViewActive} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const host=document.getElementById('prb-home');
const HINT={urgent:'ผลคัดกรองที่ระบบจัดเป็นเร่งด่วนอยู่แล้ว',overdue:'วัดซ้ำที่เลยวันกำหนด',today:'วัดซ้ำที่ครบกำหนดวันนี้',unscreened:'ยังไม่มีผลในรอบนี้'};
let ticket=0,shown='';

export async function startTask(row,p){
 // The person is checked aloud before any form opens; a house is never saved as one lump.
 if(!confirm(`กำลังจะทำงานของ\n${row.display_name||'ไม่ระบุชื่อ'}\nบ้าน ${row.house_no||'ไม่ระบุ'}${row.community?' · '+row.community:''}\nงาน: ${row.label}\n\nใช่คนนี้หรือไม่`))return false;
 if(row.kind==='screen'){
  const open=window.PHCFiveFeatures190?.openAgeScreening;if(!open){alert('แบบคัดกรองยังโหลดไม่เสร็จ กรุณารอสักครู่แล้วกดใหม่');return false;}
  const child={growth:'growth',child_development:'development'}[row.task_type];
  await open(row.source_pcucode,row.source_pid,row.display_name,null,child?{entry:child,development:child==='development'}:null);return true;
 }
 const {openFollowupCenter}=await import('./screening-followup-center-v2213.mjs?v=2.0.310');
 await openFollowupCenter(await client(),{...scopeOf(p),ownerPid:scopeOf(p).pid,exact:p.role==='staff'},row.kind==='repeat'?'ncd':row.task_type==='elderly9'?'elderly9':'other');return true;
}
// Just after the page opens, the house window may not be listening yet: keep asking for a moment, then say so.
export function openHouse(id,until=Date.now()+4000){
 const detail={houseId:id,handled:false};document.dispatchEvent(new CustomEvent('phc:open-house-detail',{detail}));
 if(detail.handled)return;
 if(Date.now()<until)setTimeout(()=>openHouse(id,until),100);else alert('หน้าบ้านยังโหลดไม่เสร็จ กรุณาลองใหม่');
}

const NEXT={screen:'คัดกรองตามแบบของช่วงวัย แล้วดูผล',watch:'สังเกตเมื่อไปเยี่ยม เจ้าหน้าที่เห็นผลแล้ว อสม. ไม่ต้องปิดเรื่องเอง',refer:'แจ้งเจ้าหน้าที่ทันที เจ้าหน้าที่เป็นผู้ปิดเรื่อง',repeat:'วัดซ้ำตามวันกำหนด งานจะปิดตามเงื่อนไขเดิมของระบบ',followup:'เปิดอ่านผลเดิม แล้วบันทึกการติดตามเรื่องนี้'};
const STATUS={open:'เปิดงาน',in_progress:'กำลังติดตาม',done:'ปิดงาน',cancelled:'ยกเลิก'};
function history(row){
 const box=el('details',{},el('summary',{text:'ประวัติสถานะ'}));
 box.addEventListener('toggle',async()=>{if(!box.open||box.dataset.done)return;box.dataset.done='1';const w=say('wait','กำลังโหลด…');box.append(w);
  try{const d=await rpc('prb_followup_history_v294',{p_followup_id:row.key.slice(9)});w.replaceWith(el('ul',{},el('li',{text:'เริ่มติดตาม '+dayText(d.created_at)}),...(d.rows||[]).filter(r=>r.from).map(r=>el('li',{text:`${timeText(r.at)} · ${STATUS[r.to]||r.to} · โดย ${r.by}`}))));}catch(e){w.replaceWith(say('bad',troubleText(e)));delete box.dataset.done;}});
 return box;
}
const owner=(row,p)=>row.owner_known===false?(p.role==='user'?'ฉัน':'อสม. ประจำบ้าน (ดูชื่อในหน้าบ้าน)'):row.volunteer_pid==null?(p.role==='user'?'ฉัน':'ยังไม่มี อสม. ประธานดูแลแทน'):Number(row.volunteer_pid)===Number(p.volunteer_pid)?'ฉัน':row.volunteer_name||'อสม. ประจำบ้าน';
export function taskCard(row,p){
 const kinds=row.buckets?.filter(b=>TAGS[b])||[];
 return el('article',{class:'prb-task',data:{key:row.key}},
  el('div',{class:'prb-tags'},...(kinds.length?kinds.map(tag):[tag('follow')])),
  el('strong',{text:row.display_name||'ไม่ระบุชื่อ'}),
  el('span',{text:`บ้าน ${row.house_no||'ไม่ระบุ'}${row.community?' · '+row.community:''}`}),
  el('p',{},el('b',{text:row.label}),` · ${row.reason||'ไม่ระบุเหตุ'}`),
  el('p',{text:'ผู้รับผิดชอบ: '+owner(row,p)}),
  el('p',{class:'prb-due',text:row.kind==='screen'?'ภายในรอบคัดกรองปัจจุบัน':row.due_on?dueText(row.due_on):row.since?`แจ้งเมื่อ ${dayText(row.since)} · ไม่มีวันกำหนดในระบบ`:'ไม่มีวันกำหนดในระบบ'}),
  el('p',{},el('b',{text:'ขั้นถัดไป: '}),row.kind==='followup'&&row.task_type==='elderly9'?NEXT[isWatch(row)?'watch':'refer']:NEXT[row.kind]||NEXT.followup),
  row.kind==='followup'&&FLAGS.serverReady?history(row):null,
  el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn main',text:row.kind==='followup'&&row.task_type==='elderly9'?'ดูผลเดิม':'ทำงานนี้',onclick:()=>startTask(row,p)}),row.house_id?el('button',{type:'button',class:'prb-btn',text:'เปิดบ้านนี้',onclick:()=>openHouse(row.house_id)}):null));
}
const TITLES={urgent:'งานเร่งด่วน',overdue:'งานเลยกำหนด',today:'ครบกำหนดวันนี้',unscreened:'ยังไม่คัดกรอง',all:'งานวันนี้เรียงตามความเร่งด่วน',repeat:'วัดความดัน น้ำตาลซ้ำ',follow:'งานที่ต้องติดตาม'};
export async function openBucket(bucket,{title}={}){
 const p=await me();if(!p)return;
 if(bucket==='unscreened'&&!FLAGS.serverReady)return openUnscreened(p);
 const at=scopeOf(p),wide=repeatIsWholeCommunity(p,at)&&bucket!=='urgent';
 const sheet=openSheet(title||TITLES[bucket]||'รายการงาน',{note:`ขอบเขต: ${scopeText(p,at)}${wide?' · งานวัดซ้ำนับทั้งชุมชน ไม่ใช่เฉพาะบ้านที่ฉันดูแล':''}`});
 const info=el('p',{class:'prb-count',role:'status'}),list=el('div',{class:'prb-list'}),more=el('button',{type:'button',class:'prb-btn wide',text:'ดูเพิ่ม',hidden:true});
 let offset=0,rows=[];
 async function page(){
  more.disabled=true;if(!offset)fill(list,say('wait','กำลังโหลดรายการ…'));
  try{
   const d=await loadBucket(p,at,bucket,offset);if(!sheet.open)return;if(!offset)fill(list,);
   rows.push(...d.rows);list.append(...d.rows.map(r=>taskCard(r,p)));offset+=d.rows.length;more.hidden=offset>=d.total;more.disabled=false;
   info.textContent=d.total>rows.length?`แสดง ${num(rows.length)} จาก ${num(d.total)} งาน`:countText(d.counts||countRows(rows));
   if(!d.total)fill(list,say('empty',bucket==='all'?'ไม่มีงานเร่งด่วนหรือวัดซ้ำในขอบเขตนี้ ดูงานคัดกรองที่หน้าสุขภาพ':'ไม่มีงานในรายการนี้'));
  }catch(e){if(!sheet.open)return;if(!offset)fill(list,say('bad',troubleText(e),page));else more.disabled=false;}
 }
 more.onclick=page;add(sheet.body,info,list,more);
 if(bucket==='all'&&!FLAGS.serverReady)add(sheet.body,el('button',{type:'button',class:'prb-btn wide',text:'งานคัดกรองที่ยังไม่ทำ',onclick:()=>openUnscreened(p)}));
 await page();
}
// Existing lists, one per kind of screening, opened with the rule that made the number.
async function openUnscreened(p){
 const at=scopeOf(p),sheet=openSheet('ยังไม่คัดกรอง',{note:`ขอบเขต: ${scopeText(p,at)} · คนหนึ่งคนอาจมีหลายงาน`});add(sheet.body,say('wait','กำลังโหลด…'));
 try{
  const d=await loadToday(p);if(!sheet.open)return;const left=(d.byType||[]).filter(t=>Number(t.due)+Number(t.partial)>0);
  fill(sheet.body,...(left.length?left.map(t=>el('button',{type:'button',class:'prb-pick',onclick:async()=>{
   if(['ncd','elderly9'].includes(t.task_type)){sheet.close();closeSheets();document.documentElement.classList.remove('prb-has-sheet');window.PHCSetHealthIntentV2058?.({filter:t.task_type==='ncd'?'due':'elderly_due'});nav('health');}
   else{const {openChildList}=await import('./child-list-v239.mjs?v=2.0.310');openChildList(await client(),t.task_type,at.scope,at.pid);}
  }},el('b',{text:t.task_label}),el('span',{text:`เหลือ ${num(Number(t.due)+Number(t.partial))} จาก ${num(t.target)} คน ›`}))):[say('empty','คัดกรองครบแล้วในขอบเขตนี้')]));
 }catch(e){if(sheet.open)fill(sheet.body,say('bad',troubleText(e)));}
}
export async function openPlaces(kind){
 const p=await me();if(!p)return;const at=scopeOf(p);
 if(at.scope!=='self'){nav('communities');return;}
 const sheet=openSheet(kind==='missing'?'บ้านที่ยังไม่มีพิกัด':'บ้านที่ต้องตรวจพิกัด',{note:'ขอบเขต: บ้านที่ฉันดูแล · หน่วยเป็นหลัง'});add(sheet.body,say('wait','กำลังโหลด…'));
 try{
  const rows=(await myHouses(p)).filter(h=>kind==='missing'?noPoint(h):!noPoint(h)&&h.review_required);if(!sheet.open)return;
  fill(sheet.body,el('p',{class:'prb-count',text:num(rows.length)+' หลัง'}),...(rows.length?rows.map(h=>el('article',{class:'prb-task'},tag('coord'),el('strong',{text:'บ้าน '+(h.house_no||'ไม่ระบุ')}),el('span',{text:h.community||''}),el('p',{text:kind==='missing'?'ยังไม่มีพิกัดในระบบ':h.review_reason||'ระบบตั้งไว้ให้ตรวจพิกัด'}),el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn main',text:'ปักหมุด / ตรวจพิกัด',onclick:()=>document.dispatchEvent(new CustomEvent('phc:open-field-house',{detail:{houseId:h.id}}))}),el('button',{type:'button',class:'prb-btn',text:'เปิดบ้านนี้',onclick:()=>openHouse(h.id)})))):[say('empty','ไม่มีบ้านในรายการนี้')]));
 }catch(e){if(sheet.open)fill(sheet.body,say('bad',troubleText(e)));}
}
export async function openAppointments(){
 const b=document.getElementById('svc-entry');if(b)return b.click();
 openSheet('นัดหมายและจองบริการ').body.append(say('empty','ตอนนี้ยังไม่มีบริการที่เปิดให้บัญชีนี้ เมื่อเจ้าหน้าที่เปิดรอบและให้สิทธิ์ ปุ่มจองจะขึ้นที่หน้าภาพรวม'));
}
export async function openMap(){if(FLAGS.phase3&&FLAGS.fieldMap){const m=await import('./prb-map-v294.mjs?v=2.0.310');return m.openFieldMap();}if(nav('communities'))document.dispatchEvent(new Event('phc:open-community-map'));}

const TITLE='งานที่ถึงกำหนด';
export const openResults=async(job,where)=>(await import('./prb-results-v294.mjs?v=2.0.310')).open(typeof job==='string'?job:'',where);
// Pages with nothing to show before the database part is installed have no door until then.
// Doors to pages that are not in the known menu bar. They stay even while the numbers load or fail.
function doors(p){
 const go=(t,data,onclick)=>el('button',{type:'button',class:'prb-btn',data,text:t,onclick}),chair=(t,name,open)=>go(t,{chair:name},async()=>(await open()).open());
 const mine=()=>go('ผลคัดกรองบ้านที่ฉันดูแล',{go:'results'},openResults),list=[...(FLAGS.newBar?[]:[go('ติดตาม',{go:'follow'},()=>nav('follow')),go('เมนูเพิ่มเติม',{go:'more'},()=>nav('more'))]),
  ...(p.role==='user'&&FLAGS.serverReady?[mine()]:[]),
  ...(p.role==='staff'&&FLAGS.phase2?[chair('ภาพรวมสำหรับประธาน','board',()=>import('./prb-board-v294.mjs?v=2.0.310')),FLAGS.serverReady?go('วิเคราะห์ผลคัดกรองชุมชน',{chair:'results'},()=>openResults('','community')):null,FLAGS.serverReady?chair('คุณภาพข้อมูลชุมชนของเรา','quality',()=>import('./prb-quality-v294.mjs?v=2.0.310')):null]:[])];
 return list.length?el('nav',{class:'prb-home prb-row prb-doors','aria-label':'เมนูอื่น'},...list):null;
}
// The appointment box keeps its place while the rest is drawn again.
const put=(first,...k)=>fill(host,FLAGS.appts&&first?box:null,first,frailOn&&first!==undefined?frailBox:null,...k);
function draw(p,d){
 const b=d.buckets||{},cell=(kind,title,n,unit,sub,action)=>{const off=n==null;return el('button',{type:'button',class:`prb-kpi ${kind}${n===0?' zero':''}${off?' off':''}`,data:{kpi:kind},onclick:action},el('span',{class:'prb-kpi-name'},el('i',{'aria-hidden':'true',text:TAGS[kind]?.[0]||'⌖'}),title),el('strong',{text:off?'ยังไม่มีข้อมูล':num(n)+' '+unit}),el('small',{text:sub}));};
 const sub=k=>b[k]==null?(k==='overdue'&&!FLAGS.serverReady?'รอฐานข้อมูล':'โหลดไม่ได้ กดเพื่อลองใหม่'):b[k].people!=null&&b[k].tasks?`${num(b[k].people)} คน`:HINT[k];
 const wide=repeatIsWholeCommunity(p,d.at);
 // Dust, booking and the picture cards stay first, as people know them. This panel only adds what those do not show.
 put(el('section',{class:'prb-home','aria-label':TITLE},
  el('h2',{text:TITLE}),
  el('p',{class:'prb-scope'},el('b',{text:scopeText(p,d.at)}),` · ${timeText(d.as_of)}`),
  el('div',{class:'prb-kpis'},
   cell('urgent','เร่งด่วน',b.urgent?.tasks,'เรื่อง',sub('urgent'),()=>b.urgent?openBucket('urgent'):render(true)),
   cell('overdue','เลยกำหนด',b.overdue?.tasks,'งาน',sub('overdue'),()=>b.overdue?openBucket('overdue'):explainOverdue()),
   cell('today','ครบวันนี้',b.today?.tasks,'งาน',wide?'นับทั้งชุมชน':sub('today'),()=>b.today?openBucket('today'):render(true))),
  el('button',{type:'button',class:'prb-start',onclick:()=>openBucket('all')},el('span',{text:'ดูรายชื่อ เรียงเรื่องเร่งด่วนก่อน'})),
  d.failed?el('p',{class:'prb-note warn',text:'บางยอดโหลดไม่สำเร็จ ช่องที่ไม่มีตัวเลขไม่ได้แปลว่าไม่มีงาน'}):null),doors(p));
}
const explainOverdue=()=>openSheet('งานเลยกำหนด').body.append(say('empty','รายการเดิมในระบบแสดงงานวัดซ้ำจนถึงวันกำหนดเท่านั้น พอเลยวันแล้วจะหายจากรายการ ยอดงานเลยกำหนดจะแสดงได้เมื่อเจ้าหน้าที่เปิดใช้ส่วนฐานข้อมูลที่เสนอไว้ ตอนนี้จึงยังไม่ทราบจำนวน ไม่ได้แปลว่าไม่มี'));
export async function render(force=false){
 if(!FLAGS.phase1||!host)return;
 const mine=++ticket,p=await me();if(mine!==ticket||!isPortalViewActive('overview'))return;
 if(!p||p.role==='admin'){if(p){refreshBox(p);refreshFrail(p);}put(p?doors(p):undefined);shown='';return;}
 const at=scopeOf(p),id=p.user_id+at.scope+at.pid;refreshBox(p);refreshFrail(p);
 if(force){refreshWork();(await import('./prb-core-v294.mjs?v=2.0.310')).invalidateShared('report-snapshot:');}
 if(shown!==id){put(el('section',{class:'prb-home'},el('h2',{text:TITLE}),say('wait','กำลังรวมงานของคุณ…')),doors(p));shown=id;}
 else host.querySelector('.prb-home:not(.prb-appt)')?.setAttribute('aria-busy','true');
 try{const d=await loadToday(p);if(mine!==ticket)return;draw(p,d);}
 catch(e){if(mine===ticket)put(el('section',{class:'prb-home'},el('h2',{text:TITLE}),say('bad',troubleText(e),()=>render(true))),doors(p));}
}
if(FLAGS.phase1){
 document.getElementById('prb-today')?.addEventListener('click',e=>{if(e.target.closest('.reload'))render(true);});
 bindPortalActivation('overview',()=>render());
 document.addEventListener('phc:care-scope-changed',()=>{if(isPortalViewActive('overview'))render();else shown='';});
 for(const ev of ['prb:saved','phc:child-work-saved'])document.addEventListener(ev,()=>{if(isPortalViewActive('overview'))setTimeout(render,50);});
}
