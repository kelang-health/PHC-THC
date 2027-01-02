// Appointments the centre made in JHCIS: who has to be told, and who was not seen after the day.
// The pages only read and note an answer. A date is changed in JHCIS by the officers, never here.
import {FLAGS,add,dayText,daysBetween,el,fill,keyFor,me,num,openSheet,refreshWork,rpc,say,scopeOf,scopeText,sharedCall,timeText,today,troubleText} from './prb-core-v294.mjs?v=2.0.306';
const PAGE=30,OLD_HOURS=36;
const args=at=>({p_scope:at.scope,p_owner_pid:at.pid});
export const counts=(p,at)=>sharedCall(keyFor(p,at,'appt-counts'),()=>rpc('prb_appt_counts_v308',args(at)),60000);
const mark=(c,i,t)=>el('span',{class:'prb-tag '+c},el('i',{'aria-hidden':'true',text:i}),t);
const past=r=>r.appt_date<today();
const state=r=>({told:()=>mark('green','✓','แจ้งแล้ว'),change:()=>mark('purple','↻',(past(r)?'ขอนัดใหม่':'ขอเลื่อน')+' · รอเจ้าหน้าที่'),unreached:()=>mark('yellow','?','ติดต่อไม่ได้'),came:()=>mark('green','✓','แจ้งว่ามาแล้ว · รอศูนย์ตรวจ')}[r.state]||(()=>past(r)?mark('yellow','?','ยังไม่พบการมารับบริการ'):mark('orange','●','ยังไม่ได้แจ้ง')))();
const weekday=d=>new Date(d+'T00:00:00+07:00').toLocaleDateString('th-TH',{weekday:'long',timeZone:'Asia/Bangkok'}).replace('วัน','');
const when=r=>{const n=daysBetween(today(),r.appt_date),d=`${weekday(r.appt_date)} ${dayText(r.appt_date)}`;return n<0?`เลยนัดมา ${num(-n)} วัน · นัด${d}`:`${n===0?'วันนี้':n===1?'พรุ่งนี้':`อีก ${num(n)} วัน`} · ${d}${r.appt_time?` · ${r.appt_time} น.`:' · ไม่ระบุเวลา'}`;};
const trouble=e=>/APPT_CHANGED/.test(e?.message)?'วันนัดเปลี่ยนหรือถูกยกเลิกแล้ว กรุณากลับไปเปิดรายการใหม่':/APPT_RESULT/.test(e?.message)?'เลือกผลนี้ไม่ได้ กรุณาตรวจวันที่':troubleText(e);

// The answer buttons. A wrong tap can be put right: "แก้ผล" shows the buttons again.
function answer(r,done){
 const box=el('div',{class:'prb-appt-answer'});let open=!r.state||(past(r)&&r.state==='unreached');
 async function send(result,want=null){
  for(const b of box.querySelectorAll('button,input'))b.disabled=true;
  try{const a=await rpc('prb_appt_tell_v308',{p_pcucode:r.source_pcucode,p_ref:r.ref,p_date:r.appt_date,p_result:result,p_want:want});Object.assign(r,{state:a.state,told_at:a.at,want_date:want});open=!r.state;refreshWork();document.dispatchEvent(new CustomEvent('prb:appt-saved'));draw();done?.();}
  catch(e){draw();add(box,say('bad',trouble(e)+' · ยังไม่ได้บันทึก'));}
 }
 const btn=(text,result,main)=>el('button',{type:'button',class:'prb-btn'+(main?' main':''),data:{tell:result},text,onclick:()=>result==='change'?ask():send(result)});
 function ask(){
  const day=el('input',{type:'date',min:today(),'aria-label':'วันที่สะดวก'});
  fill(box,el('label',{},'วันที่สะดวก (ไม่บังคับ)',day),el('p',{class:'prb-note',text:'เจ้าหน้าที่เป็นผู้เปลี่ยนวันนัด วันนัดเดิมยังใช้อยู่จนกว่าจะขึ้นวันใหม่'}),
   el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn main',data:{send:'change'},text:'ส่งคำขอ',onclick:()=>{if(day.value&&day.value<today())return day.reportValidity();send('change',day.value||null);}}),el('button',{type:'button',class:'prb-btn',text:'กลับ',onclick:draw})));day.focus();
 }
 function draw(){
  fill(box,el('p',{class:'prb-appt-state'},state(r),r.state?` ${timeText(r.told_at)}`:null),r.want_date?el('p',{text:'สะดวก '+dayText(r.want_date)}):null,
   !r.can_tell?null:open?el('div',{class:'prb-row'},past(r)?btn('มาแล้ว','came',true):btn('แจ้งแล้ว','told',true),btn(past(r)?'ขอนัดใหม่':'ขอเลื่อน','change'),btn('ติดต่อไม่ได้','unreached'))
    :el('div',{class:'prb-row'},el('button',{type:'button',class:'prb-btn',data:{fix:'1'},text:'แก้ผล',onclick(){open=true;draw();}}),r.officer&&['change','came'].includes(r.state)?el('button',{type:'button',class:'prb-btn',data:{tell:'reset'},text:'ตรวจแล้ว เอาออกจากรายการรอ',onclick:()=>send('reset')}):null));
 }
 draw();return box;
}
const card=(r,p,done)=>el('article',{class:'prb-task',data:{appt:r.ref}},el('strong',{text:r.display_name||'ไม่ระบุชื่อ'}),el('span',{text:`บ้าน ${r.house_no||'ไม่ระบุ'}${p.role==='admin'&&r.community?' · '+r.community:''}`}),el('p',{class:'prb-due',text:when(r)}),
 el('p',{text:[r.label,r.place].filter(Boolean).join(' · ')}),answer(Object.assign(r,{officer:p.role==='admin'}),done),el('button',{type:'button',class:'prb-btn',text:'เปิดบ้าน',onclick:async()=>(await import('./prb-today-v294.mjs?v=2.0.306')).openHouse(r.house_id)}));
const stale=c=>Date.now()-Date.parse(c.as_of)>OLD_HOURS*36e5?el('p',{class:'prb-note warn',text:'ข้อมูลนัดเก่ากว่า 1 วัน วันนัดอาจเปลี่ยนแล้ว กรุณาถามศูนย์ก่อนแจ้ง'}):null;
const TABS=[['today','วันนี้'],['tomorrow','พรุ่งนี้'],['week','ใน 7 วัน'],['late','เลยนัด'],['waiting','รอศูนย์']];
const EMPTY={today:'วันนี้ไม่มีนัด',tomorrow:'พรุ่งนี้ไม่มีนัด',week:'ไม่มีนัดใน 7 วันนี้',late:'ไม่มีคนเลยนัดที่ต้องถาม',waiting:'ไม่มีเรื่องรอศูนย์'};

export async function open(first='',where=''){
 const p=await me();if(!p||!FLAGS.appts)return;
 const at=p.role==='staff'&&where?{scope:where,pid:null}:scopeOf(p),s=openSheet(at.scope==='community'?'นัดหมายของชุมชน':'นัดหมาย',{note:'ขอบเขต: '+scopeText(p,at)}),wide=['community','all'].includes(at.scope);
 let tab=first,c=null,ticket=0;const head=el('div',{class:'prb-list'}),list=el('section',{class:'prb-list'}),more=el('div');
 async function top(){
  c=await counts(p,at);if(!s.open)return false;
  if(!c.enabled){fill(s.body,say('empty','ชุมชนนี้ยังไม่เปิดใช้รายการนัด หรือศูนย์ยังไม่ส่งข้อมูลนัดมา'));return false;}
  tab||=p.role==='admin'&&c.waiting?'waiting':c.today?'today':c.tomorrow?'tomorrow':'week';
  fill(head,el('p',{class:'prb-count',text:'ข้อมูลนัดจากศูนย์ ณ '+timeText(c.as_of)}),stale(c),el('div',{class:'prb-chips'},...TABS.filter(([k])=>c[k]||k===tab||!['today','waiting'].includes(k)).map(([k,t])=>el('button',{type:'button',class:'prb-btn','aria-pressed':String(k===tab),data:{tab:k},text:`${t} ${num(c[k])}`,onclick:()=>{tab=k;run();}}))));
  return true;
 }
 async function page(from,mine){
  const d=await rpc('prb_appt_list_v308',{...args(at),p_bucket:tab,p_limit:PAGE,p_offset:from});if(!s.open||mine!==ticket)return;
  if(!from)fill(list,tab==='late'&&d.total?el('p',{class:'prb-note',text:'อาจมารับบริการแล้ว แต่ข้อมูลยังไม่ขึ้นระบบ ให้ถามก่อน อย่าเพิ่งสรุปว่าไม่มา · แสดงย้อนหลัง 14 วัน'}):null,d.total?null:say('empty',EMPTY[tab]));
  let owner=from?list.dataset.owner:null;
  for(const r of d.rows){
   const key=String(r.volunteer_pid??'-');if(wide&&key!==owner){const o=d.owners.find(x=>String(x.pid??'-')===key);add(list,el('h3',{data:{owner:key}},r.owner_name||'บ้านที่ยังไม่มี อสม.',['today','tomorrow','week'].includes(tab)?` · แจ้งแล้ว ${num(o?.told)} จาก ${num(o?.total)}`:` · ${num(o?.total)} นัด`));}
   owner=key;add(list,card(r,p,()=>top().catch(()=>{})));
  }
  list.dataset.owner=owner??'';const shown=from+d.rows.length;
  fill(more,shown<d.total&&d.rows.length?el('button',{type:'button',class:'prb-btn wide',text:`ดูเพิ่ม (แสดง ${num(shown)} จาก ${num(d.total)})`,onclick:async e=>{e.currentTarget.disabled=true;try{await page(shown,mine);}catch(err){fill(more,say('bad',troubleText(err),()=>page(shown,mine)));}}}):null);
 }
 async function run(){
  const mine=++ticket;fill(more);fill(list,say('wait','กำลังโหลด…'));if(!head.isConnected)fill(s.body,head,list,more);
  try{if(await top())await page(0,mine);}catch(e){if(s.open&&mine===ticket)fill(list,say('bad',troubleText(e),run));}
 }
 run();
}

// One box on the overview page. It stays away while the community does not take part and while nothing is known yet; the follow-up page always has the way in.
export const box=el('section',{class:'prb-home prb-appt','aria-label':'นัดหมายที่ต้องแจ้ง',hidden:true});let ticket=0,seen='';
export async function refreshBox(p){
 if(!FLAGS.appts)return;const mine=++ticket,at=scopeOf(p),id=[p.user_id,at.scope,at.pid].join(':');if(seen!==id){box.hidden=true;fill(box);}
 try{
  const c=await counts(p,at);if(mine!==ticket)return;seen=id;box.hidden=!c.enabled;if(!c.enabled)return fill(box);
  const note=[c.untold?`ยังไม่ได้แจ้ง ${num(c.untold)} นัด`:c.week?'แจ้งครบแล้ว':'',c.late?`เลยนัด ${num(c.late)} นัด`:'',c.waiting?`รอศูนย์ ${num(c.waiting)} นัด`:''].filter(Boolean).join(' · ');
  fill(box,el('h2',{text:'นัดหมายที่ต้องแจ้ง'}),el('p',{class:'prb-scope'},el('b',{text:scopeText(p,at)}),' · '+timeText(c.as_of)),stale(c),
   el('button',{type:'button',class:'prb-pick',data:{appt:'open'},onclick:()=>open()},el('b',{text:`📅 ${c.today?`วันนี้ ${num(c.today)} นัด · `:''}พรุ่งนี้ ${num(c.tomorrow)} นัด · ใน 7 วัน ${num(c.week)} นัด`}),el('span',{text:note||'ไม่มีนัดใน 7 วันนี้'})));
 }catch(e){if(mine===ticket&&seen===id){/* the last good numbers stay, with their time */}}
}
document.addEventListener('prb:appt-saved',async()=>{const p=await me();if(p&&box.isConnected)refreshBox(p);});

// Totals for the chair's own page. No names.
export function boardCard(p){
 const e=el('section',{class:'prb-card',data:{board:'appt'},hidden:true});if(!FLAGS.appts)return null;const at={scope:'community',pid:null};
 counts(p,at).then(c=>{if(!c.enabled)return;const fact=(k,v)=>el('div',{class:'prb-fact'},el('span',{text:k}),el('strong',{text:num(v)+' นัด'}));e.hidden=false;
  fill(e,el('h3',{text:'นัดหมายใน 7 วัน'}),el('p',{text:'ข้อมูลนัด ณ '+timeText(c.as_of)}),stale(c),el('div',{class:'prb-facts'},fact('มีนัด',c.week),fact('แจ้งแล้ว',c.week_told),fact('ยังไม่ได้แจ้ง',c.week-c.week_told-c.week_change-c.week_unreached),fact('ขอเลื่อน',c.week_change),fact('ติดต่อไม่ได้',c.week_unreached),fact('เลยนัด ยังไม่พบการมา',c.late)),
   el('button',{type:'button',class:'prb-btn main',text:'ดูรายชื่อแยกตาม อสม.',onclick:()=>open('week','community')}));}).catch(err=>{e.hidden=false;fill(e,el('h3',{text:'นัดหมายใน 7 วัน'}),say('bad',troubleText(err)));});
 return e;
}

// House page: the appointment stands right under the name.
document.addEventListener('phc:house-detail-rendered',async e=>{
 const {root,data,houseId}=e.detail;if(!FLAGS.appts||!data?.health_access)return;
 try{const rows=await rpc('prb_appt_house_v308',{p_house_id:houseId});if(!root.isConnected)return;
  root.querySelectorAll('[data-hq-appt]').forEach(x=>x.remove());const after=new Map();
  for(const r of rows||[]){const id=r.source_pcucode+':'+r.source_pid,at=after.get(id)||[...root.querySelectorAll('[data-hq-member]')].find(x=>x.dataset.hqMember===id);if(!at)continue;
   const note=el('section',{class:'prb-note prb-house-appt',data:{hqAppt:r.ref}},el('p',{},'📅 ',el('b',{text:r.display_name}),' มีนัด'),el('p',{class:'prb-due',text:when(r)}),el('p',{text:[r.label,r.place].filter(Boolean).join(' · ')}),answer(r));at.after(note);after.set(id,note);}
 }catch{/* the house page works without it; the lists say what failed */}
});
