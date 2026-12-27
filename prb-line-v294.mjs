// Daily LINE summary: each person chooses. Sending stays off for everyone until officers turn it on in the database.
import {FLAGS,add,el,fill,me,num,openSheet,rpc,say,troubleText} from './prb-core-v294.mjs?v=2.0.293';
import {loadToday} from './prb-work-v294.mjs?v=2.0.293';
const text=d=>{const b=d?.buckets||{},n=(k,u)=>b[k]==null?'ยังไม่มีข้อมูล':`${num(b[k].tasks)} ${u}`;return `งานวันนี้ พระบาท พลัส\nเร่งด่วน ${n('urgent','เรื่อง')}\nเลยกำหนด ${n('overdue','งาน')}\nครบกำหนดวันนี้ ${n('today','งาน')}\nเปิดดูรายชื่อหลังเข้าสู่ระบบ`;};
export async function open(){
 const p=await me();if(!p)return;const s=openSheet('สรุปงานรายวันทาง LINE',{note:'ส่งเฉพาะยอดรวมและลิงก์เข้าระบบ ไม่มีชื่อ โรค บ้านเลขที่ หรือผลตรวจ'});add(s.body,say('wait','กำลังโหลด…'));
 async function run(){
  try{
   const [pref,today]=await Promise.all([FLAGS.serverReady?rpc('prb_line_daily_pref_v294',{p_enabled:null,p_hour:null}):null,p.role==='admin'?null:loadToday(p).catch(()=>null)]);if(!s.open)return;
   const sample=el('section',{class:'prb-card'},el('h3',{text:'ตัวอย่างข้อความ (ยังไม่ส่ง)'}),el('pre',{class:'prb-preview',text:text(today)}));
   const facts=el('div',{class:'prb-card'},el('p',{text:'การเชื่อม LINE ใช้รับข่าว ส่วนการเข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่านยังใช้ได้ตามเดิม'}),el('p',{text:'ภาพสรุปที่กดทำเองในหน้าผลงานเป็นคนละเรื่องกับข้อความนี้ ผู้ใช้เลือกส่งเองทุกครั้ง'}));
   if(!pref)return fill(s.body,say('empty','ยังตั้งค่าไม่ได้ รอเปิดใช้ส่วนฐานข้อมูล และตอนนี้ระบบไม่ได้ส่งข้อความนี้ให้ใคร'),sample,facts);
   const hour=el('select',{id:'prb-hour'},...Array.from({length:14},(_,i)=>i+6).map(h=>el('option',{value:String(h),selected:h===Number(pref.send_hour),text:`${String(h).padStart(2,'0')}.00 น.`}))),msg=el('p',{class:'prb-count',role:'status',text:pref.enabled?'เปิดรับอยู่':'ปิดรับอยู่'});
   const save=async on=>{form.querySelectorAll('button').forEach(b=>{b.disabled=true;});try{await rpc('prb_line_daily_pref_v294',{p_enabled:on,p_hour:Number(hour.value)});await run();}catch(e){msg.textContent=troubleText(e);form.querySelectorAll('button').forEach(b=>{b.disabled=false;});}};
   const form=el('form',{class:'prb-form prb-card',onsubmit:e=>{e.preventDefault();save(true);}},msg,el('label',{for:'prb-hour',text:'เวลาที่อยากรับ'}),hour,el('button',{class:'prb-btn main',disabled:!pref.linked,text:pref.enabled?'บันทึกเวลา':'เปิดรับสรุปงาน'}),pref.enabled?el('button',{type:'button',class:'prb-btn',text:'ปิดรับ',onclick:()=>save(false)}):null);
   fill(s.body,pref.sending_on?null:el('p',{class:'prb-note warn',text:'ระบบส่งจริงยังปิดอยู่ ตั้งค่าไว้ก่อนได้ จะยังไม่มีข้อความส่งออก'}),pref.linked?null:el('p',{class:'prb-note warn',text:'ต้องเชื่อม LINE ก่อน เปิดที่ เพิ่มเติม › เชื่อม LINE'}),form,sample,facts);
  }catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),run));}
 }
 run();
}
