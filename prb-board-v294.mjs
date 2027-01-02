// Chair's board: the community at a glance and the load of each volunteer. Sorted by name, never by who did most.
import {boardCard} from './prb-appt-v308.mjs?v=2.0.306';
import {FLAGS,add,client,dayText,el,esc,fill,keyFor,known,me,nav,num,openSheet,rpc,say,scopeOf,setScope,share,sharedCall,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.306';
import {fieldSummary} from './prb-work-v294.mjs?v=2.0.306';
import {openMap} from './prb-today-v294.mjs?v=2.0.306';
const at={scope:'community',pid:null},pctText=(n,d)=>{const p=share(n,d);return p==null?'ยังไม่มีเป้าหมาย':`${num(n)} จาก ${num(d)} (ร้อยละ ${p.toLocaleString('th-TH',{minimumFractionDigits:1})})`;};
async function load(p){
 if(FLAGS.serverReady)return {...await sharedCall(keyFor(p,at,'board'),()=>rpc('prb_chair_board_v294'),60000),full:true};
 const c=await client(),[field,load,tasks]=await Promise.all([fieldSummary(p,at),sharedCall(keyFor(p,at,'load'),async()=>{const r=await c.from('volunteer_workload').select('source_pid,display_name,community,house_count,review_count').eq('community',p.community);if(r.error)throw r.error;return r.data;},120000),
  sharedCall(`field-volunteer-tasks-v289:${p.user_id}`,async()=>{const r=await c.rpc('field_volunteer_tasks_v289');if(r.error||!Array.isArray(r.data?.rows))throw r.error||Error('no rows');return r.data;},300000).catch(()=>null)]);
 const sum=(pid,i)=>tasks?tasks.rows.filter(r=>Number(r[0])===Number(pid)).reduce((n,r)=>n+Number(r[i]||0),0):null;
 return {as_of:field?.as_of,community:p.community,coverage:field?.tasks||[],totals:{volunteers:load?.length??null},volunteers:(load||[]).map(v=>({volunteer_pid:v.source_pid,display_name:v.display_name,houses:v.house_count,target:sum(v.source_pid,2),complete:sum(v.source_pid,3)})).sort((a,b)=>String(a.display_name).localeCompare(String(b.display_name),'th'))};
}
export async function open(){
 const p=await me();if(p?.role!=='staff')return;
 const s=openSheet('ภาพรวมสำหรับประธาน',{note:'ขอบเขต: ทั้งชุมชน'+(p.community?' · '+p.community:'')});
 async function run(){
  fill(s.body,say('wait','กำลังรวมข้อมูลชุมชน…'));
  try{
   const d=await load(p);if(!s.open)return;const t=d.totals||{},cell=(k,v,u)=>el('div',{class:'prb-fact'},el('span',{text:k}),el('strong',{text:v==null?'ยังไม่มีข้อมูล':num(v)+' '+u}));
   fill(s.body,el('p',{class:'prb-count',text:'ข้อมูล ณ '+timeText(d.as_of)}),
    boardCard(p),
    el('div',{class:'prb-facts'},cell('อสม.',t.volunteers,'คน'),cell('บ้าน',t.houses,'หลัง'),cell('ประชากร',t.people,'คน'),cell('บ้านไม่มีผู้ดูแล',t.houses_without_volunteer,'หลัง'),cell('งานเลยกำหนด',t.overdue,'งาน'),cell('คำขอรอตรวจ',t.requests_waiting,'เรื่อง'),cell('ติดต่อไม่ได้',t.not_reached,'คน')),
    d.full?null:el('p',{class:'prb-note',text:'ช่อง “ยังไม่มีข้อมูล” รอเปิดใช้ส่วนฐานข้อมูล ไม่ได้แปลว่าเป็นศูนย์'}),
    el('section',{class:'prb-card'},el('h3',{text:'ความครอบคลุมแยกงาน'}),...(d.coverage||[]).map(c=>{const n=share(c.complete,c.target);return el('div',{class:'prb-cover'},el('p',{},el('b',{text:c.task_label}),el('br'),pctText(c.complete,c.target)),n==null?null:el('progress',{max:'100',value:String(n),'aria-label':c.task_label}));}),d.coverage?.length?null:el('p',{text:'ยังไม่มีข้อมูล'})),
    el('div',{class:'prb-row'},FLAGS.fieldMap?el('button',{type:'button',class:'prb-btn',text:'เปิดแผนที่งาน',onclick:openMap}):null,el('button',{type:'button',class:'prb-btn main',text:'ดูตัวอย่างก่อนแชร์',onclick:()=>preview(d)})),
    el('section',{class:'prb-list'},el('h3',{text:'ภาระงานราย อสม.'}),el('p',{class:'prb-note',text:'เรียงตามชื่อ ภาระแต่ละคนต่างกัน จึงไม่จัดอันดับจากจำนวนงาน'}),...(d.volunteers||[]).map(v=>el('article',{class:'prb-task'},el('strong',{text:v.display_name||'ไม่ระบุชื่อ'}),
      el('dl',{class:'prb-dl'},...[['บ้าน',v.houses,'หลัง'],['ประชากร',v.people,'คน'],['ผู้สูงอายุ',v.older,'คน'],['เรื่องที่ต้องติดตาม',v.followups,'เรื่อง'],['ถึงหรือเลยกำหนด',v.due_now,'งาน']].filter(x=>x[1]!=null).flatMap(([k,n,u])=>[el('dt',{text:k}),el('dd',{text:num(n)+' '+u})]),el('dt',{text:'งานคัดกรอง'}),el('dd',{text:v.target==null?'ยังไม่มีข้อมูล':pctText(v.complete,v.target)})),
      el('button',{type:'button',class:'prb-btn',text:'ดูงานของคนนี้',onclick:()=>{s.close();setScope('volunteer',v.volunteer_pid);nav('health');}}))),d.volunteers?.length?null:say('empty','ยังไม่มีข้อมูล อสม. ในชุมชนนี้')));
  }catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),run));}
 }
 run();
}
// Totals only, shown exactly as they will be sent. The person chooses where it goes; nothing is sent by the system.
function preview(d){
 const t=d.totals||{},line=(k,v,u)=>v==null?null:`${k} ${num(v)} ${u}`;
 const text=[`สรุปงาน อสม. ${d.community||''}`,`ข้อมูล ณ ${timeText(d.as_of)}`,line('บ้าน',t.houses,'หลัง'),line('งานเลยกำหนด',t.overdue,'งาน'),line('คำขอรอตรวจ',t.requests_waiting,'เรื่อง'),...(d.coverage||[]).map(c=>`${c.task_label}: ${pctText(c.complete,c.target)}`),'พระบาท พลัส (PRB-PHC)'].filter(Boolean).join('\n');
 const s=openSheet('ตัวอย่างก่อนแชร์',{note:'มีเฉพาะยอดรวม ไม่มีชื่อ อสม. ประชาชน บ้านเลขที่ หรือผลตรวจ'}),msg=el('p',{class:'prb-count',role:'status'});
 add(s.body,el('pre',{class:'prb-preview',text}),el('div',{class:'prb-row'},navigator.share?el('button',{type:'button',class:'prb-btn main',text:'เลือกที่ส่ง',onclick:()=>navigator.share({text}).catch(()=>{})}):null,el('button',{type:'button',class:'prb-btn',text:'คัดลอกข้อความ',onclick:()=>navigator.clipboard.writeText(text).then(()=>{msg.textContent='คัดลอกแล้ว';},()=>{msg.textContent='คัดลอกไม่ได้ กรุณากดค้างที่ข้อความ';})})),msg,el('button',{type:'button',class:'prb-btn wide',text:'ทำภาพส่ง LINE หรือ Excel ที่หน้าผลงาน',onclick:()=>nav('work')}));
}
