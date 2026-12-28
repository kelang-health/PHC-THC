// One household page: what each member still needs, a guided home visit, and a summary before leaving.
// Nothing is saved for the whole house. Each person opens their own existing form and is confirmed first.
import {client,FLAGS,TAGS,add,canManage,dayText,dueText,el,esc,fill,me,num,openSheet,rpc,say,tag,timeText,troubleText} from './prb-core-v294.mjs?v=2.0.302';
import {isWatch,loadHouseTasks} from './prb-work-v294.mjs?v=2.0.302';
import {startTask} from './prb-today-v294.mjs?v=2.0.302';
import {openPersonHistory} from './prb-person-v294.mjs?v=2.0.302';
let visit=null,now=null;
const store={get(k){try{return JSON.parse(sessionStorage.getItem(k)||'null');}catch{return null;}},set(k,v){try{v?sessionStorage.setItem(k,JSON.stringify(v)):sessionStorage.removeItem(k);}catch{}}};
const idOf=m=>m.source_pcucode+':'+m.source_pid;
// Which form fits an age is decided by the existing screening plan; here it is only described.
const about=m=>{const a=Number(m.age_years);return m.service_target_active===false?'ไม่นับในงานเชิงรุก':!Number.isFinite(a)?'ไม่มีอายุในระบบ':a<6?'เด็ก 0–5 ปี: น้ำหนัก ส่วนสูง พัฒนาการ':a>=60?'ผู้สูงอายุ: เบาหวาน ความดัน และ 9 ด้าน':a>=35?'อายุ 35 ปีขึ้นไป: เบาหวาน ความดัน':'ไม่มีแบบคัดกรองประจำของช่วงวัยนี้';};
// 35 with neither disease and still not in the target: the birthday came after 1 January.
const late=m=>m.service_target_active!==false&&Number(m.age_years)===35&&m.ncd_target===false&&!m.known_ncd;
const known=m=>m.service_target_active!==false&&m.ncd_target&&!m.screened_current_fy?[{key:'ncd:'+idOf(m),kind:'screen',label:'คัดกรองเบาหวาน ความดัน',reason:'ยังไม่มีผลในรอบนี้',buckets:['unscreened'],...m}]:[];

// Who moved the pin, how, and how far. The distance is for reading only; it blocks nothing.
function pinHistory(id){
 const d=el('details',{class:'prb-card'},el('summary',{text:'ประวัติการปักหมุด'}));
 d.addEventListener('toggle',async()=>{if(!d.open||d.dataset.done)return;d.dataset.done='1';const w=say('wait','กำลังโหลด…');d.append(w);
  try{const r=await rpc('prb_pin_history_v294',{p_house_id:id});w.replaceWith(r?.length?el('ul',{class:'prb-steps'},...r.map(x=>el('li',{text:`${timeText(x.at)} · ${x.source==='gps'?'ใช้ GPS':'ปรับหมุดบนแผนที่'} · ${x.accuracy_m==null?'ไม่มีค่าความแม่นยำ':'คลาดเคลื่อนราว '+num(Math.round(x.accuracy_m))+' ม.'} · ${x.moved_m==null?'ปักครั้งแรก':'ห่างจากจุดเดิม '+num(x.moved_m)+' ม.'} · โดย ${x.by}`}))):say('empty','ยังไม่เคยแก้หมุดในระบบนี้'));}catch(e){w.replaceWith(say('bad',troubleText(e)));delete d.dataset.done;}});
 return d;
}
document.addEventListener('phc:house-detail-rendered',async e=>{
 if(!FLAGS.phase2)return;const {root,data,houseId}=e.detail,p=await me();
 if(!p||!data?.health_access||!root.isConnected||root.querySelector('[data-prb-visit]'))return;
 const box=el('section',{class:'prb-visit',data:{prbVisit:'1'}});const people=root.querySelector('.hq31-members')?.closest('section'),place=root.querySelector('[data-hq-place]');
 if(FLAGS.serverReady&&data.house?.latitude!=null&&data.house?.longitude!=null)place?.append(pinHistory(houseId));
 const key=`prb294:visit:${p.user_id}:${houseId}`,house=data.house||{},members=data.members||[];
 let tasks=null,failed='';
 const all=m=>tasks?tasks.filter(t=>t.source_pcucode===m.source_pcucode&&Number(t.source_pid)===Number(m.source_pid)):known(m),of=m=>all(m).filter(t=>!isWatch(t));
 visit={key,houseId,members,house,data:store.get(key),draw,load};draw();await load();
 // After a save the numbers are asked for again. If that fails the older, higher ones stay.
 async function load(fresh){if(FLAGS.serverReady)try{tasks=(await loadHouseTasks(p,houseId,fresh)).rows||[];failed='';}catch(err){if(!tasks)failed=troubleText(err);}draw();}
 function draw(){
  if(!root.isConnected||!people?.isConnected)return;const v=visit?.key===key?visit.data:null,left=members.reduce((n,m)=>n+of(m).length,0);
  if(tasks)members.forEach(label);
  // The names stay first. Only while a visit is running does its list go above them.
  const at=v?people?.parentElement:people;if(at&&box.parentElement!==at)v?people.before(box):people.append(box);
  fill(box,
   el('p',{},tasks?`งานค้าง ${num(left)} งาน · ${num(new Set(tasks.filter(t=>!isWatch(t)).map(idOf)).size)} คน`:`งานที่ทราบ ${num(left)} งาน (เฉพาะเบาหวาน ความดัน) งานอื่นเห็นเมื่อเปิดรายคน`),
   failed?el('p',{class:'prb-note warn',text:'งานค้างรายคน: '+failed}):null,
   !v?el('button',{type:'button',class:'prb-start',onclick(){visit.data={at:new Date().toISOString(),done:{}};store.set(key,visit.data);draw();box.scrollIntoView({block:'start'});}},el('span',{text:'เริ่มเยี่ยมบ้าน'}),el('small',{text:'ทำทีละคน ระบบสรุปให้ก่อนออก'}))
    :el('div',{class:'prb-list'},el('p',{class:'prb-count',text:`กำลังเยี่ยม · เริ่ม ${timeText(v.at)}`}),...members.map(m=>person(m,v)),el('button',{type:'button',class:'prb-btn main wide',text:'สรุปและจบการเยี่ยม',onclick:()=>summary(v)})));
 }
 // The words after a name count every kind of open work, by the same list as the total below the names.
 function label(m){
  const card=[...people.querySelectorAll('[data-hq-member]')].find(e=>e.dataset.hqMember===idOf(m)),words=card?.querySelector('[data-hq-work]'),list=card?.querySelector('[data-hq-work-list]');if(!words)return;
  const mine=of(m),watch=all(m).some(isWatch),urgent=mine.some(t=>t.buckets?.includes('urgent')),off=m.service_target_active===false;
  words.textContent=mine.length?`${urgent?'เร่งด่วน · ':''}ค้าง ${num(mine.length)} งาน`:off?'ไม่นับงานเชิงรุก':watch?'เฝ้าระวัง':m.known_ncd?'ไม่ค้าง · มีโรคเดิม':late(m)?'ไม่ค้าง · นับเป้าปีหน้า':'ไม่มีงานค้าง';
  words.closest('.hq31-member-status').dataset.work=urgent?'urgent':mine.length?'open':watch&&!off?'watch':'none';
  list.hidden=!mine.length;fill(list,el('b',{text:'งานที่ค้าง'}),el('ul',{},...mine.map(t=>el('li',{text:t.label+(t.due_on?' · '+dueText(t.due_on):'')}))));
 }
 function person(m,v){
  const state=v.done[idOf(m)],mine=of(m),watch=all(m).filter(isWatch);
  return el('article',{class:'prb-task',data:{visitPerson:idOf(m)}},el('strong',{text:m.display_name||'ไม่ระบุชื่อ'}),el('span',{text:[m.age_years!=null&&num(m.age_years)+' ปี',about(m)].filter(Boolean).join(' · ')}),
   ...(state?[el('p',{class:'prb-note'+(state.state==='queued'?' warn':''),text:state.state==='queued'?'รอส่ง: เก็บในเครื่องนี้ ยังไม่ถึงระบบ':state.state==='missed'?'ไม่พบตัววันนี้ (ยังไม่ได้แจ้งเจ้าหน้าที่)':`✓ บันทึกแล้ว ${state.label||''}`})]:[]),
   ...mine.map(t=>el('p',{},...(t.buckets||[]).filter(b=>TAGS[b]).map(tag),' ',el('b',{text:t.label}),` · ${t.reason}`,t.due_on?el('span',{class:'prb-due',text:' · '+dueText(t.due_on)}):null)),
   watch.length?el('p',{class:'prb-watch'},tag('watch'),' ',watch.map(t=>t.label.replace(/^เฝ้าระวัง · /,'')).join(', ')):null,
   mine.length?null:el('p',{text:tasks?'ไม่มีงานค้างในระบบ':'ยังไม่ทราบงานค้างทั้งหมดของคนนี้'}),
   el('div',{class:'prb-row'},...(mine.length&&tasks?mine:[{...m,kind:'screen',label:'คัดกรองตามวัย',key:idOf(m)}]).map(t=>el('button',{type:'button',class:'prb-btn main',text:t.kind==='screen'?'บันทึก: '+t.label:'ทำงาน: '+t.label,onclick:async()=>{now=idOf(m);if(!await startTask({...t,house_no:house.house_no,community:house.community},p))now=null;}})),
    el('button',{type:'button',class:'prb-btn',text:'ดูประวัติ',onclick:()=>openPersonHistory({...m,house_no:house.house_no},{over:true})}),
    el('button',{type:'button',class:'prb-btn',text:'ไม่พบตัว / ย้าย / เสียชีวิต',onclick:()=>away(m,v)})));
 }
 function away(m,v){
  const s=openSheet('แจ้งสถานะ: '+(m.display_name||''),{over:true,note:'แจ้งให้เจ้าหน้าที่ตรวจเท่านั้น ไม่ลบประวัติและไม่แก้ทะเบียน'});
  const mark=()=>{v.done[idOf(m)]={state:'missed'};store.set(key,v);draw();s.close();};
  add(s.body,el('button',{type:'button',class:'prb-pick',onclick:mark},el('b',{text:'ไม่พบตัววันนี้'}),el('span',{text:'จำไว้ในสรุปการเยี่ยมครั้งนี้เท่านั้น ยังไม่แจ้งใคร'})),
   el('button',{type:'button',class:'prb-pick',onclick(){s.close();[...root.querySelectorAll('[data-hq-residence-menu]')].find(b=>b.dataset.pcucode===String(m.source_pcucode)&&Number(b.dataset.pid)===Number(m.source_pid))?.click();}},el('b',{text:'ติดต่อไม่ได้ / อยู่นอกพื้นที่ / ย้ายทะเบียน'}),el('span',{text:'ใช้แบบแจ้งเดิม ส่งให้เจ้าหน้าที่ตรวจ'})),
   FLAGS.serverReady?el('button',{type:'button',class:'prb-pick',onclick:async ev=>{
     const b=ev.currentTarget,note=prompt('ใครแจ้ง และแจ้งเมื่อไร (ไม่ใส่เลขบัตรหรือข้อมูลสุขภาพ)');if(note==null)return;if(!confirm(`ส่งให้เจ้าหน้าที่ตรวจกรณีเสียชีวิต\n${m.display_name}\n\nระบบจะไม่แก้ทะเบียนจนกว่าเจ้าหน้าที่ตรวจหลักฐาน`))return;b.disabled=true;
     try{const r=await rpc('prb_review_add_v294',{p_kind:'deceased',p_ref:'person:'+idOf(m),p_note:note});alert(r?.duplicate?'มีเรื่องนี้รอตรวจอยู่แล้ว ไม่ส่งซ้ำ':'ส่งให้เจ้าหน้าที่ตรวจแล้ว');s.close();}catch(err){alert(troubleText(err));b.disabled=false;}
    }},el('b',{text:'แจ้งเสียชีวิต'}),el('span',{text:'ส่งเข้าคิวเจ้าหน้าที่ตรวจหลักฐาน'})):el('p',{class:'prb-note',text:'แจ้งเสียชีวิตผ่านระบบ: รอเปิดใช้ส่วนฐานข้อมูล ระหว่างนี้แจ้งเจ้าหน้าที่ศูนย์โดยตรง'}));
 }
 function summary(v){
  const done=members.filter(m=>['saved','queued'].includes(v.done[idOf(m)]?.state)),wait=members.filter(m=>v.done[idOf(m)]?.state==='queued'),rest=members.filter(m=>!done.includes(m)&&(of(m).length||v.done[idOf(m)]?.state==='missed'));
  const s=openSheet(`สรุปการเยี่ยมบ้าน ${house.house_no||''}`,{over:true}),line=(title,list)=>el('div',{class:'prb-card'},el('h3',{text:`${title} ${num(list.length)} คน`}),list.length?el('p',{text:list.map(m=>m.display_name+(v.done[idOf(m)]?.state==='missed'?' (ไม่พบตัว)':'')).join(', ')}):null);
  add(s.body,line('บันทึกแล้ว',done),line('ยังค้าง',rest),wait.length?el('p',{class:'prb-note warn',text:`มี ${num(wait.length)} คนรอส่ง ต้องต่อเน็ตแล้วกดส่งจากปุ่มสถานะด้านบน`}):null,el('p',{class:'prb-note',text:'การจบเยี่ยมไม่ปิดงานให้ใคร งานที่ค้างยังอยู่ในรายการเดิม'}),
   el('button',{type:'button',class:'prb-btn main wide',text:'จบการเยี่ยม',onclick(){store.set(key,null);visit.data=null;s.close();root.querySelector('[data-hq-close]')?.click();}}),el('button',{type:'button',class:'prb-btn wide',text:'กลับไปทำต่อ',onclick:()=>s.close()}));
 }
});
// The queue tells what really happened to the form that was opened for the person in "now".
document.addEventListener('prb:save-state',e=>{if(e.detail.state==='saved')visit?.load(true);if(!visit?.data||!now||!['saved','queued'].includes(e.detail.state))return;visit.data.done[now]={state:e.detail.state,label:e.detail.label};store.set(visit.key,visit.data);visit.draw();});
// Some forms open on another page. This button leads back to the house until the visit is finished.
const bar=document.getElementById('prb-bar');let back=null;
function showBack(){
 const on=visit?.data&&!document.querySelector('[data-hq-overlay]:not([hidden])');back?.remove();back=null;if(!on||!bar)return;
 const {houseId,house}=visit;back=el('button',{type:'button',class:'prb-btn main prb-back',onclick:()=>document.dispatchEvent(new CustomEvent('phc:open-house-detail',{detail:{houseId}}))},`กำลังเยี่ยมบ้าน ${house.house_no||''} · กลับไปทำต่อ`);bar.append(back);
}
for(const ev of ['phc:portal-view-changed','prb:save-state','phc:house-detail-rendered'])document.addEventListener(ev,()=>setTimeout(showBack,30));
document.addEventListener('click',e=>{if(e.target.closest?.('[data-hq-close],[data-hq-overlay]'))setTimeout(showBack,30);});
(await client()).auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'){visit=null;now=null;showBack();try{for(const k of Object.keys(sessionStorage))if(k.startsWith('prb294:visit:'))sessionStorage.removeItem(k);}catch{}}});
