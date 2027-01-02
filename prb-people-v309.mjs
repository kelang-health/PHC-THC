// Everybody registered in a house is shown, with a label under the name. Who is a target does not change.
// People JHCIS says live elsewhere (type 2 and 4) are grey. Booking or screening one of them first asks for "has lived here for more than 6 months".
// The server keeps that answer, opens only that person, and puts them in the officers' list to be put right in JHCIS.
import {client,FLAGS,add,el,fill,num,rpc,say,troubleText} from './prb-core-v294.mjs?v=2.0.312';
export const on=FLAGS.people&&FLAGS.serverReady;
const IN='อยู่ในพื้นที่และเป้าหมายบริการ',OUT='ไม่อยู่ในพื้นที่';
// Pictures only help the eye; the words beside them say the same.
export const pic=k=>el('i',{class:'prb-3d '+k,'aria-hidden':'true'});
const face=age=>pic('face '+(age==null?'none':age<6?'baby':age<15?'child':age<35?'youth':age<60?'work':'old'));
export const label=(inside,confirmed)=>el('span',{class:'prb-live '+(inside||confirmed?'in':'out'),data:{live:inside?'in':confirmed?'confirmed':'out'}},pic(inside||confirmed?'in':'out'),el('span',{text:inside||confirmed?IN:OUT}),confirmed?el('small',{text:'ยืนยันแล้ว รอเจ้าหน้าที่แก้ใน JHCIS'}):null);
const trouble=e=>({RESIDENT_EXCLUDED:'เจ้าหน้าที่ตรวจแล้วว่าไม่อยู่ในพื้นที่ ถ้ากลับมาอยู่จริง กรุณาแจ้งเจ้าหน้าที่',RESIDENT_NOT_ALLOWED:'บัญชีนี้ยืนยันคนนี้ไม่ได้ หรือข้อมูลเพิ่งเปลี่ยน กรุณาเปิดใหม่',RESIDENT_HAS_BOOKING:'คนนี้มีคิวจองอยู่ ต้องยกเลิกคิวก่อนจึงจะยกเลิกคำยืนยันได้'})[String(e?.message||'').match(/RESIDENT_[A-Z]+/)?.[0]]||troubleText(e).replace('ยังโหลดไม่ได้','ยังไม่ได้บันทึก');

// The warning. It sits in the card itself, so it also shows inside the booking window. done() runs only after the server has kept the answer.
export function warning(p,what,done,cancel){
 const note=el('div'),yes=el('button',{type:'button',class:'prb-btn main wide','data-live-yes':true,text:'ยืนยันว่าอยู่ในพื้นที่มากกว่า 6 เดือน'}),no=el('button',{type:'button',class:'prb-btn wide','data-live-no':true,text:'ไม่ใช่ / ยังไม่แน่ใจ',onclick:()=>cancel()});
 yes.onclick=async()=>{yes.disabled=no.disabled=true;fill(note,say('wait','กำลังบันทึก…'));
  try{await rpc('prb_resident_confirm_v309',{p_pcucode:p.source_pcucode,p_pid:Number(p.source_pid),p_over_6_months:true});p.confirmed=true;p.can_undo=true;done();}
  catch(e){fill(note,say('bad',trouble(e)));yes.disabled=no.disabled=false;}};
 return el('div',{class:'prb-live-ask',role:'group','aria-label':'คำเตือนก่อน'+what},el('b',{class:'prb-3d-line'},pic('warn'),el('span',{text:`ตามทะเบียน ${p.display_name||'คนนี้'} ไม่อยู่ในพื้นที่`})),
  el('p',{text:`ยังไม่ใช่เป้าหมายบริการ ก่อน${what} ให้ถามคนในบ้านว่าอยู่จริงเกิน 6 เดือนแล้วหรือไม่`}),el('p',{text:'ถ้าเสียชีวิตหรือย้ายไปแล้ว อย่ากดยืนยัน ให้แจ้งเจ้าหน้าที่'}),yes,no,note);
}

const canBook=()=>Boolean(document.getElementById('svc-entry'));
function screen(p){const open=window.PHCFiveFeatures190?.openAgeScreening;if(!open)return alert('แบบคัดกรองยังโหลดไม่เสร็จ กรุณารอสักครู่แล้วกดใหม่');return open(p.source_pcucode,Number(p.source_pid),p.display_name);}
const book=p=>document.dispatchEvent(new CustomEvent('prb:book-person',{detail:{query:p.display_name}}));
// The buttons of one person, or the warning that stands before them.
function actions(p,repaint){
 const box=el('div',{class:'prb-live-actions'});
 const buttons=()=>{
  if(p.excluded)return fill(box,el('p',{class:'prb-note',text:'เจ้าหน้าที่ตรวจแล้วว่าไม่อยู่ในพื้นที่ จึงยังจองหรือคัดกรองไม่ได้ ถ้ากลับมาอยู่จริง กรุณาแจ้งเจ้าหน้าที่'}));
  const go=(what,fn)=>()=>p.confirmed?fn(p):fill(box,warning(p,what,()=>{repaint();fn(p);},buttons));
  fill(box,el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn','data-live-screen':true,onclick:go('คัดกรอง',screen)},pic('screen'),'คัดกรอง'),canBook()?el('button',{type:'button',class:'prb-btn','data-live-book':true,onclick:go('จองบริการ',book)},pic('book'),'จองบริการ'):null),
   p.confirmed&&p.can_undo?el('button',{type:'button',class:'prb-btn','data-live-undo':true,text:'ยืนยันผิดคน · ยกเลิกคำยืนยัน',onclick:undo}):null);
 };
 async function undo(ev){
  if(!confirm(`ยกเลิกคำยืนยันของ\n${p.display_name}\n\nจะกลับเป็น “ไม่อยู่ในพื้นที่” ผลที่บันทึกไว้แล้วยังอยู่`))return;const b=ev.currentTarget;b.disabled=true;box.querySelector('.prb-state')?.remove();
  try{await rpc('prb_resident_undo_v309',{p_pcucode:p.source_pcucode,p_pid:Number(p.source_pid)});p.confirmed=false;repaint();}catch(e){b.disabled=false;add(box,say('bad',trouble(e)));}
 }
 buttons();return box;
}
const facts=p=>[p.age_years==null?'ไม่มีวันเกิดในระบบ':`อายุ ${num(p.age_years)} ปี`,p.gender].filter(Boolean).join(' · ');

// House page: a label for every member, then the others of the register.
function houseCard(p){
 const card=el('details',{class:'hq31-member prb-away',data:{away:p.source_pcucode+':'+p.source_pid}});
 const paint=()=>fill(card,el('summary',{},el('span',{},el('strong',{class:'prb-3d-line'},face(p.age_years),el('span',{text:p.display_name||'ไม่ระบุชื่อ'})),el('small',{text:facts(p)}),label(false,p.confirmed))),el('div',{class:'hq31-member-body'},actions(p,paint)));
 paint();return card;
}
if(on)document.addEventListener('phc:house-detail-rendered',async e=>{
 const {root,data,houseId}=e.detail,list=root.querySelector('.hq31-members');if(!data?.health_access||!list)return;
 const members=data.members||[];
 for(const m of members){const card=[...list.querySelectorAll('[data-hq-member]')].find(x=>x.dataset.hqMember===m.source_pcucode+':'+m.source_pid);const name=card?.querySelector('summary strong');if(name){name.classList.add('prb-3d-line');name.replaceChildren(face(m.age_years),el('span',{text:name.textContent}));}card?.querySelector('summary small')?.after(label(m.service_target_active!==false));}
 const wait=say('wait','กำลังโหลดคนที่เหลือในทะเบียนบ้าน…');list.append(wait);
 const load=async()=>{
  try{
   const d=await rpc('prb_away_people_v309',{p_house_id:houseId,p_query:null});if(!list.isConnected)return;
   wait.remove();list.querySelector('.prb-state.bad')?.remove();const rows=d.rows||[];
   if(rows.length){if(!members.length)list.querySelector('.hq31-note')?.remove();const h=list.closest('section').querySelector('h3');if(h)h.textContent=`คนในทะเบียนบ้าน ${num(members.length+d.total)} คน · ไม่อยู่ในพื้นที่\u00a0${num(d.total)}\u00a0คน`;list.append(...rows.map(houseCard));}
   if(d.total>rows.length)list.append(el('p',{class:'hq31-note',text:`แสดง ${num(rows.length)} คนแรกจาก ${num(d.total)} คน`}));
   if(d.unclear)list.append(el('p',{class:'hq31-note','data-live-unclear':true,text:`อีก ${num(d.unclear)} รายชื่อปิดในทะเบียน JHCIS แล้ว (เช่น เสียชีวิตหรือย้ายออก) ไม่แสดงชื่อ · สงสัยให้ถามเจ้าหน้าที่`}));
  }catch(err){if(!list.isConnected)return;wait.remove();list.querySelector('.prb-state.bad')?.remove();list.append(say('bad','คนที่ไม่อยู่ในพื้นที่: '+troubleText(err),()=>{list.querySelector('.prb-state.bad')?.remove();list.append(wait);load();}));}
 };
 await load();
});

// Name search on the health page: matches who are not in the area stand in a box of their own, so the lists and totals stay as they were.
if(on){
 const input=document.getElementById('health-search'),status=document.getElementById('health-field-status');
 if(input&&status){
  const box=el('section',{class:'prb-live-found',id:'prb-live-found',hidden:true,'aria-label':'ชื่อที่ตรงกันแต่ไม่อยู่ในพื้นที่'});status.after(box);let ticket=0,timer=0,shown='';
  const clear=()=>{ticket++;clearTimeout(timer);shown='';box.hidden=true;box.replaceChildren();};
  const row=p=>{const a=el('article',{class:'prb-card',data:{away:p.source_pcucode+':'+p.source_pid}}),paint=()=>fill(a,el('strong',{class:'prb-3d-line'},face(p.age_years),el('span',{text:p.display_name||'ไม่ระบุชื่อ'})),el('span',{text:[facts(p),`บ้าน ${p.house_no||'ไม่ระบุ'}`,p.community].filter(Boolean).join(' · ')}),label(false,p.confirmed),actions(p,paint));paint();return a;};
  const find=async term=>{const mine=++ticket;
   try{const d=await rpc('prb_away_people_v309',{p_house_id:null,p_query:term});if(mine!==ticket)return;shown=term;box.hidden=!d.rows?.length;fill(box,el('h3',{text:`ชื่อตรงกันแต่ไม่อยู่ในพื้นที่ ${num(d.total)} คน`}),...(d.rows||[]).map(row),d.total>d.rows.length?el('p',{class:'prb-note',text:`แสดง ${num(d.rows.length)} คนแรก พิมพ์ชื่อให้ยาวขึ้นเพื่อค้นให้แคบลง`}):null);}
   catch(err){if(mine!==ticket)return;shown=term;box.hidden=false;fill(box,say('bad','คนที่ไม่อยู่ในพื้นที่: '+troubleText(err),()=>find(term)));}};
  input.addEventListener('input',()=>{const term=input.value.trim();clear();if(term.length>=2)timer=setTimeout(()=>find(term),400);});
  // Other buttons empty the search box without telling anybody.
  const check=()=>setTimeout(()=>{if(shown&&input.value.trim()!==shown)clear();},50);
  document.addEventListener('click',check);document.addEventListener('phc:portal-view-changed',check);
  (await client()).auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT')clear();});
 }
}
