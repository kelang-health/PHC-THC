// Read-only list of member requests an admin has already handled but that are not finished:
// sent back for correction, or approved and waiting for JHCIS. Loaded only when opened.
const states={pending_jhcis_update:'รอยืนยันข้อมูลเดิมใน JHCIS',review_required:'ต้องตรวจเพิ่มเติม',pending_jhcis_create:'รอบันทึก/ยืนยันใน JHCIS'};
// Reasons come from the last JHCIS check. For a person found there, the check keeps
// 'review_required' when the birth date differs, so such a request cannot be linked yet even
// though its note says ready.
const reasons=[
 ['birth','คนและบ้านตรง แต่วันเกิดไม่ตรงกับ JHCIS',/(?!)/],
 ['ready','มีแล้วใน JHCIS · พร้อมเชื่อม',/พร้อมเชื่อม/],
 ['other_house','พบคนเดิม แต่ทะเบียนอยู่คนละบ้าน',/คนละบ้าน/],
 ['house_check','พบคนเดิม แต่บ้านยังต้องตรวจ',/บ้านยังต้องตรวจ/],
 ['not_found','ยังไม่พบคนนี้ใน JHCIS',/ยังไม่พบ/]
];
export function reasonOf(text,state){
 const note=String(text||'').trim(),hit=reasons.find(r=>r[2].test(note));
 const birth=state==='review_required'&&['ready','other_house','house_check'].includes(hit?.[0]);
 if(birth&&hit[0]==='ready')return {key:'birth',label:reasons[0][1]};
 return hit?{key:hit[0],label:hit[1]+(birth?' และวันเกิดไม่ตรง':'')}:{key:'other',label:note||'ยังไม่มีผลตรวจกับ JHCIS'};
}
const reasonNames=[...reasons.map(r=>[r[0],r[1]]),['other','เหตุผลอื่น']];
export function waitingRows(rows,now=Date.now()){
 return (rows||[]).filter(r=>r.status!=='pending').map(r=>{
  const sent=Date.parse(r.created_at||'');
  return {name:r.full_name||'ไม่ระบุชื่อ',house:[r.house_no&&'บ้าน '+r.house_no,r.moo&&'หมู่ '+r.moo].filter(Boolean).join(' '),community:r.community||'ไม่ระบุชุมชน',
   requester:r.requester_name||'ไม่ระบุ',state:(r.status==='needs_correction'?'ส่งกลับแก้ไข':'อนุมัติแล้ว')+' · '+(states[r.jhcis_verification_status]||'ยังไม่จบ'),
   reason:reasonOf(r.reason,r.jhcis_verification_status),checked:Date.parse(r.checked_at||''),
   sent,days:Number.isFinite(sent)?Math.max(0,Math.floor((now-sent)/86400000)):null};
 }).sort((a,b)=>(a.sent||Infinity)-(b.sent||Infinity)); // oldest first
}
export async function openWaitingRequests(load){
 if(document.querySelector('#member-waiting'))return;
 const dialog=document.createElement('dialog');dialog.id='member-waiting';dialog.setAttribute('aria-labelledby','member-waiting-title');
 dialog.innerHTML='<header><strong id="member-waiting-title">คำขอสมาชิกที่ยังไม่จบ</strong><button type="button" data-close>ปิด ×</button></header><div class="body"><p role="status">กำลังโหลด…</p><label hidden>เหตุผลที่ค้าง<select data-reason></select></label><label hidden>ชุมชน<select data-community></select></label><div data-list></div></div>';
 const status=dialog.querySelector('[role=status]'),pick=dialog.querySelector('[data-community]'),why=dialog.querySelector('[data-reason]'),list=dialog.querySelector('[data-list]');
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
 let rows;
 try{const {data,error}=await load();if(error||!Array.isArray(data))throw Error();rows=waitingRows(data);}
 catch{status.textContent='โหลดรายชื่อไม่ได้ กรุณาปิดแล้วเปิดอีกครั้ง';return;}
 if(!dialog.open)return;
 const count=new Map();for(const r of rows)count.set(r.community,(count.get(r.community)||0)+1);
 pick.append(new Option('ทุกชุมชน ('+rows.length+')',''));
 for(const [name,n] of [...count].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'th')))pick.append(new Option(name+' ('+n+')',name));
 pick.parentElement.hidden=count.size<2;
 why.append(new Option('ทุกเหตุผล ('+rows.length+')',''));
 for(const [key,label] of reasonNames){const n=rows.filter(r=>r.reason.key===key).length;if(n)why.append(new Option(label+' ('+n+')',key));}
 why.parentElement.hidden=why.options.length<3;
 const draw=()=>{
  const shown=rows.filter(r=>(!pick.value||r.community===pick.value)&&(!why.value||r.reason.key===why.value));
  status.textContent=shown.length?shown.length+' คำขอ · ส่งมานานสุดอยู่บน · ดูอย่างเดียว':rows.length?'ไม่มีคำขอตามตัวกรองนี้':'ไม่มีคำขอค้าง';
  list.replaceChildren(...shown.map(r=>{
   const card=document.createElement('article'),why=document.createElement('em');
   why.className=r.reason.key;why.textContent=r.reason.label;
   for(const [tag,text] of [['strong',r.name],['span',[r.house,r.community].filter(Boolean).join(' · ')],['span','ผู้แจ้ง: '+r.requester],['span',r.state],['b',r.days==null?'ไม่ทราบวันที่ส่ง':'ส่งมาแล้ว '+r.days.toLocaleString('en')+' วัน ('+new Date(r.sent).toLocaleDateString('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'})+')']]){
    const e=document.createElement(tag);e.textContent=text;card.append(e);
   }
   card.querySelector('strong').after(why);
   if(Number.isFinite(r.checked)){const e=document.createElement('small');e.textContent='ตรวจกับ JHCIS ล่าสุด '+new Date(r.checked).toLocaleDateString('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'});card.append(e);}
   return card;
  }));
 };
 pick.onchange=why.onchange=draw;draw();
}
