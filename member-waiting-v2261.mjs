// Read-only list of member requests an admin has already handled but that are not finished:
// sent back for correction, or approved and waiting for JHCIS. Loaded only when opened.
const states={pending_jhcis_update:'รอยืนยันข้อมูลเดิมใน JHCIS',review_required:'ต้องตรวจเพิ่มเติม',pending_jhcis_create:'รอบันทึก/ยืนยันใน JHCIS'};
export function waitingRows(rows,now=Date.now()){
 return (rows||[]).filter(r=>r.status!=='pending').map(r=>{
  const sent=Date.parse(r.created_at||'');
  return {name:r.full_name||'ไม่ระบุชื่อ',house:[r.house_no&&'บ้าน '+r.house_no,r.moo&&'หมู่ '+r.moo].filter(Boolean).join(' '),community:r.community||'ไม่ระบุชุมชน',
   requester:r.requester_name||'ไม่ระบุ',state:(r.status==='needs_correction'?'ส่งกลับแก้ไข':'อนุมัติแล้ว')+' · '+(states[r.jhcis_verification_status]||'ยังไม่จบ'),
   sent,days:Number.isFinite(sent)?Math.max(0,Math.floor((now-sent)/86400000)):null};
 }).sort((a,b)=>(a.sent||Infinity)-(b.sent||Infinity)); // oldest first
}
export async function openWaitingRequests(load){
 if(document.querySelector('#member-waiting'))return;
 const dialog=document.createElement('dialog');dialog.id='member-waiting';dialog.setAttribute('aria-labelledby','member-waiting-title');
 dialog.innerHTML='<header><strong id="member-waiting-title">คำขอสมาชิกที่ยังไม่จบ</strong><button type="button" data-close>ปิด ×</button></header><div class="body"><p role="status">กำลังโหลด…</p><label hidden>ชุมชน<select></select></label><div data-list></div></div>';
 const status=dialog.querySelector('[role=status]'),pick=dialog.querySelector('select'),list=dialog.querySelector('[data-list]');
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
 const draw=()=>{
  const shown=rows.filter(r=>!pick.value||r.community===pick.value);
  status.textContent=shown.length?shown.length+' คำขอ · ส่งมานานสุดอยู่บน · ดูอย่างเดียว':'ไม่มีคำขอค้าง';
  list.replaceChildren(...shown.map(r=>{
   const card=document.createElement('article');
   for(const [tag,text] of [['strong',r.name],['span',[r.house,r.community].filter(Boolean).join(' · ')],['span','ผู้แจ้ง: '+r.requester],['span',r.state],['b',r.days==null?'ไม่ทราบวันที่ส่ง':'ส่งมาแล้ว '+r.days.toLocaleString('en')+' วัน ('+new Date(r.sent).toLocaleDateString('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'})+')']]){
    const e=document.createElement(tag);e.textContent=text;card.append(e);
   }
   return card;
  }));
 };
 pick.onchange=draw;draw();
}
