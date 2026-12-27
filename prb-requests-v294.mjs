// Requests a person has sent: houses and members, with the officer's reason when sent back. The same record is corrected; no copy is made.
import {FLAGS,add,dayText,el,esc,fill,invalidateShared,keyFor,me,nav,num,openSheet,rpc,say,scopeOf,sharedCall,troubleText} from './prb-core-v294.mjs?v=2.0.298';
import {openHouse} from './prb-today-v294.mjs?v=2.0.298';
const HOUSE={pending_jhcis_create:'รอเจ้าหน้าที่ตรวจ',pending_jhcis_update:'รอเจ้าหน้าที่ตรวจ',review_required:'รอเจ้าหน้าที่ตรวจ',needs_correction:'ส่งกลับให้แก้ไข'},
 MEMBER={pending:'รอเจ้าหน้าที่ตรวจ',needs_correction:'ส่งกลับให้แก้ไข',verified:'ตรวจแล้ว รอเชื่อมทะเบียน',rejected:'ไม่รับคำขอ'},
 REVIEW={waiting:'รอเจ้าหน้าที่ตรวจ',checking:'เจ้าหน้าที่กำลังตรวจ',returned:'ส่งกลับ ขอข้อมูลเพิ่ม',resolved:'ปิดเรื่องแล้ว'};
export const KIND={duplicate_person:'ชื่อซ้ำ',person_without_house:'บ้านที่ผูกไว้ใช้ไม่ได้',volunteer_mismatch:'ผู้ดูแลไม่ตรง',duplicate_house:'บ้านเลขที่ซ้ำ',missing_birth:'ไม่มีวันเกิด',stale:'ข้อมูลเก่า',moved:'แจ้งย้าย',not_found:'ไม่พบตัว',deceased:'แจ้งเสียชีวิต'};
export {REVIEW};
export async function open(){
 const p=await me();if(!p)return;
 const s=openSheet('คำขอที่ส่งไว้',{note:'รายการที่ส่งกลับ ให้แก้รายการเดิม ไม่ต้องส่งใหม่'});add(s.body,say('wait','กำลังโหลดคำขอ…'));
 const at={scope:'requests',pid:null};
 try{
  const [houses,members,reviews]=await Promise.allSettled([sharedCall(keyFor(p,at,'houses'),()=>rpc('my_pending_house_requests_v2050'),30000),FLAGS.serverReady?rpc('prb_member_requests_v294',{p_limit:50}):Promise.resolve(null),FLAGS.serverReady?rpc('prb_review_list_v294',{p_status:'open',p_limit:30,p_offset:0}):Promise.resolve(null)]);
  if(!s.open)return;const parts=[],bad=r=>r.status==='rejected';
  const back=r=>/correction/.test(r.verification_status||r.status||'');
  parts.push(section('บ้านที่แจ้งเพิ่มหรือแก้ไข',bad(houses)?[say('bad',troubleText(houses.reason))]:(houses.value||[]).sort((a,b)=>back(b)-back(a)).map(h=>card(back(h),`บ้าน ${h.house_no||'ไม่ระบุ'} หมู่ ${h.moo||'–'} · ${h.community||''}`,HOUSE[h.verification_status]||h.verification_status,h.verification_note||h.review_reason,h.created_at,
   el('button',{type:'button',class:'prb-btn main',text:back(h)?'แก้ไขรายการนี้':'ดูหรือแก้ไข',onclick:async()=>{const f=window.PHCFieldRequestEdits2122?.openHouse;if(!f)return alert('แบบแก้ไขยังโหลดไม่เสร็จ กรุณาลองใหม่');try{await f(h.id,()=>{invalidateShared('prb294:');s.close();open();});}catch(e){alert(e.message||'เปิดแบบแก้ไขไม่สำเร็จ');}}})))));
  if(members.value)parts.push(section('สมาชิกที่แจ้งเพิ่ม',members.value.map(r=>card(back(r),`${r.full_name} · บ้าน ${r.house_no||'ไม่ระบุ'}`,r.status==='verified'&&r.linked?'เชื่อมทะเบียนแล้ว รอตรวจว่าเห็นชื่อในบ้าน':MEMBER[r.status]||r.status,r.review_note,r.created_at,el('button',{type:'button',class:'prb-btn main',text:back(r)?'เปิดบ้านเพื่อแก้ไข':'เปิดบ้านนี้',onclick:()=>openHouse(r.house_id)})))));
  else parts.push(section('สมาชิกที่แจ้งเพิ่ม',[bad(members)?say('bad',troubleText(members.reason)):el('p',{class:'prb-note',text:'ดูคำขอสมาชิกได้ในหน้าบ้านแต่ละหลัง หัวข้อ “เพิ่ม/เชื่อมสมาชิก” รายการรวมทุกบ้านรอเปิดใช้ส่วนฐานข้อมูล'}),el('button',{type:'button',class:'prb-btn wide',text:'ไปหน้าบ้าน',onclick:()=>nav('houses')})]));
  if(reviews.value)parts.push(section('เรื่องที่ส่งให้เจ้าหน้าที่ตรวจ',(reviews.value.rows||[]).map(r=>card(r.status==='returned',`${KIND[r.kind]||r.kind} · บ้าน ${r.house_no||'ไม่ระบุ'}`,REVIEW[r.status]||r.status,r.history?.at(-1)?.note||r.reason,r.created_at))));
  fill(s.body,...parts);
 }catch(e){if(s.open)fill(s.body,say('bad',troubleText(e)));}
}
const section=(title,rows)=>el('section',{class:'prb-list'},el('h3',{text:title}),...(rows.length?rows:[say('empty','ไม่มีรายการ')]));
const card=(back,title,status,why,at,...buttons)=>el('article',{class:'prb-task'},el('span',{class:'prb-tag '+(back?'red':'blue')},back?'↩ ':'… ',status),el('strong',{text:title}),back||why?el('p',{class:back?'prb-note warn':''},el('b',{text:'เหตุผล: '}),why||'เจ้าหน้าที่ไม่ได้ระบุ กรุณาสอบถาม'):null,el('p',{text:'ส่งเมื่อ '+dayText(at)}),el('div',{class:'prb-row'},...buttons));
