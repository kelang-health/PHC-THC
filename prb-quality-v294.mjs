// Data-quality findings and the officer's checking queue. Findings are questions, not verdicts: nothing is merged, deleted or overwritten.
import {FLAGS,add,dayText,el,fill,me,num,openSheet,rpc,say,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.311';
import {openHouse} from './prb-today-v294.mjs?v=2.0.311';
import {KIND,REVIEW} from './prb-requests-v294.mjs?v=2.0.311';
const HELP={duplicate_person:'ชื่อและวันเกิดตรงกันมากกว่าหนึ่งรายการ',person_without_house:'ผูกกับบ้านที่ถูกแทนที่หรือยังไม่ยืนยัน',volunteer_mismatch:'บ้านไม่มี อสม. หรือชุมชนไม่ตรงกัน',duplicate_house:'เลขที่ หมู่ และชุมชนเหมือนกัน',missing_birth:'จัดกลุ่มอายุไม่ได้',stale:'ไม่ได้ปรับปรุงพร้อมรอบล่าสุด'};
export async function open(){
 const p=await me();if(!['admin','staff'].includes(p?.role))return;
 const s=openSheet('คุณภาพข้อมูลชุมชนของเรา',{note:`ขอบเขต: ${p.role==='admin'?'ทุกชุมชน':p.community||''} · คนในชุมชนรู้ดีที่สุดว่าข้อมูลตรงไหม ช่วยกันบอก แล้วเจ้าหน้าที่ตรวจในทะเบียน ระบบไม่แก้เอง`});
 if(!FLAGS.serverReady){add(s.body,say('empty','การตรวจนี้ต้องเปิดใช้ส่วนฐานข้อมูลก่อน ตอนนี้จึงยังไม่ทราบจำนวน ไม่ได้แปลว่าข้อมูลถูกต้องทั้งหมด'),el('p',{class:'prb-note',text:'ระหว่างนี้ใช้รายการบ้านรอตรวจและคำขอสมาชิกที่หน้าผลงานตามเดิม'}));return;}
 async function home(){
  fill(s.body,say('wait','กำลังตรวจข้อมูล…'));
  try{const d=await rpc('prb_quality_v294',{p_kind:'',p_limit:1,p_offset:0});if(!s.open)return;
   fill(s.body,el('p',{class:'prb-count',text:'ตรวจเมื่อ '+timeText(d.as_of)}),el('button',{type:'button',class:'prb-btn main wide',text:'คิวรอตรวจ',onclick:queue}),...Object.keys(HELP).map(k=>el('button',{type:'button',class:'prb-pick',data:{kind:k},onclick:()=>list(k)},el('b',{text:`${KIND[k]} · ${num(d.counts?.[k])} รายการ`}),el('span',{text:HELP[k]}))));
  }catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),home));}
 }
 async function list(kind,offset=0){
  if(!offset)fill(s.body,el('button',{type:'button',class:'prb-btn',text:'‹ ทุกหัวข้อ',onclick:home}),el('h3',{text:KIND[kind]}),say('wait','กำลังโหลด…'));
  try{const d=await rpc('prb_quality_v294',{p_kind:kind,p_limit:30,p_offset:offset});if(!s.open)return;s.body.querySelector('.prb-state,.more')?.remove();
   add(s.body,...(d.rows||[]).map(r=>{const send=el('button',{type:'button',class:'prb-btn main',text:r.queued?'อยู่ในคิวแล้ว':'ส่งให้เจ้าหน้าที่ตรวจ',disabled:r.queued,onclick:async()=>{send.disabled=true;try{const x=await rpc('prb_review_add_v294',{p_kind:r.kind,p_ref:r.ref,p_note:r.reason});send.textContent=x?.duplicate?'อยู่ในคิวแล้ว':'✓ ส่งเข้าคิวแล้ว';}catch(e){send.disabled=false;alert(troubleText(e));}}});
     return el('article',{class:'prb-task',data:{ref:r.ref}},r.display_name?el('strong',{text:r.display_name}):null,el('span',{text:`บ้าน ${r.house_no||'ไม่ระบุ'} · ${r.community||''}`}),el('p',{},el('b',{text:'เหตุผล: '}),r.reason),el('div',{class:'prb-row'},send,r.house_id?el('button',{type:'button',class:'prb-btn',text:'เปิดบ้านนี้',onclick:()=>openHouse(r.house_id)}):null));}));
   if(!d.total)add(s.body,say('empty','ไม่พบรายการในหัวข้อนี้'));else if(offset+d.rows.length<d.total)add(s.body,el('button',{type:'button',class:'prb-btn wide more',text:`ดูเพิ่ม (${num(offset+d.rows.length)} จาก ${num(d.total)})`,onclick:()=>list(kind,offset+d.rows.length)}));
  }catch(e){if(s.open){s.body.querySelector('.prb-state')?.remove();add(s.body,say('bad',troubleText(e),()=>list(kind,0)));}}
 }
 async function queue(){
  fill(s.body,el('button',{type:'button',class:'prb-btn',text:'‹ ทุกหัวข้อ',onclick:home}),el('h3',{text:'คิวรอตรวจ'}),say('wait','กำลังโหลด…'));
  try{const d=await rpc('prb_review_list_v294',{p_status:'open',p_limit:50,p_offset:0});if(!s.open)return;s.body.querySelector('.prb-state').remove();
   const decide=async(r,status,need)=>{const note=need?prompt('เหตุผล (อย่างน้อย 5 ตัวอักษร ไม่ใส่เลขบัตรหรือข้อมูลสุขภาพ)'):'';if(note==null)return;if(need&&note.trim().length<5)return alert('กรุณาระบุเหตุผลให้ชัดเจน');try{await rpc('prb_review_set_v294',{p_id:r.id,p_status:status,p_note:note});queue();}catch(e){alert(troubleText(e));}};
   add(s.body,el('p',{class:'prb-count',text:num(d.total)+' เรื่อง'}),...(d.rows?.length?d.rows.map(r=>el('article',{class:'prb-task'},el('span',{class:'prb-tag '+(r.status==='returned'?'orange':'blue'),text:REVIEW[r.status]}),el('strong',{text:`${KIND[r.kind]||r.kind}${r.display_name?' · '+r.display_name:''}`}),el('span',{text:`บ้าน ${r.house_no||'ไม่ระบุ'} · ${r.community||''} · ส่งเมื่อ ${dayText(r.created_at)}`}),r.reason?el('p',{text:'เหตุผล: '+r.reason}):null,
     r.history?.length?el('details',{},el('summary',{text:'ประวัติการตรวจ'}),el('ul',{},...r.history.map(h=>el('li',{text:`${timeText(h.at)} · ${REVIEW[h.status]||h.status}${h.by?' · '+h.by:''}${h.note?' · '+h.note:''}`})))):null,
     d.can_decide?el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn',text:'กำลังตรวจ',onclick:()=>decide(r,'checking',false)}),el('button',{type:'button',class:'prb-btn',text:'ส่งกลับ',onclick:()=>decide(r,'returned',true)}),el('button',{type:'button',class:'prb-btn main',text:'ตรวจแล้ว ปิดเรื่อง',onclick:()=>decide(r,'resolved',true)})):null)):[say('empty','ไม่มีเรื่องรอตรวจ')]));
  }catch(e){if(s.open)fill(s.body,say('bad',troubleText(e),queue));}
 }
 home();
}
