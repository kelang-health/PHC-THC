import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=2.0.290';
import {getSharedSupabase,getSharedProfile,sharedCall,invalidateShared,isPortalViewActive,bindPortalActivation} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {openWaitingRequests} from './member-waiting-v2261.mjs?v=2.0.290';
import {queuePanel} from './field-queue-v227.mjs?v=2.0.242';
// Aggregate sizes only. Never retain URLs, query strings, names or payloads.
const traffic=Object.create(null);
if(typeof PerformanceObserver!=='undefined'){
 try{
  const observer=new PerformanceObserver(list=>{
   for(const e of list.getEntries()){
    const u=new URL(e.name);
    if(u.origin!==new URL(SUPABASE_URL).origin)continue;
    const key=u.pathname.startsWith('/storage/')?'ไฟล์':u.pathname.includes('/admin_followup_report_')?'รายชื่อ':u.pathname.startsWith('/rest/')?'ฐานข้อมูล':'อื่น ๆ';
    const v=traffic[key]??={n:0,bytes:0,missing:0};
    v.n++;if(e.encodedBodySize)v.bytes+=e.encodedBodySize;else v.missing++;
   }
  });observer.observe({type:'resource',buffered:true});
 }catch{}
}
const client=await getSharedSupabase(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const host=document.getElementById('prb-today');
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
const stamp=v=>new Date(v).toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Bangkok'});
const nav=view=>document.querySelector('#portal-nav [data-portal-view="'+view+'"]:not([hidden])')?.click();
let epoch=0,owner,role,view=null; // view: scope chosen by staff, shared with the care dashboard
const savedView=()=>{
 try{
  const scope=localStorage.getItem('phc.care.scope')||localStorage.getItem('phc.field.scope'),pid=Number(localStorage.getItem('phc.care.volunteer'))||null;
  if(scope==='community')return {scope,pid:null};
  if(scope==='volunteer'&&pid)return {scope,pid};
 }catch{}
 return {scope:'self',pid:null};
};
const viewText={self:'งานที่ยังเหลือของบ้านที่ฉันดูแล',volunteer:'งานที่ยังเหลือของ อสม. ที่เลือก',community:'งานที่ยังเหลือของทั้งชุมชน'};
document.addEventListener('phc:care-scope-changed',e=>{
 const scope=Object.hasOwn(viewText,e.detail?.scope)?e.detail.scope:'self',pid=scope==='volunteer'?Number(e.detail.volunteer_pid)||null:null;
 if(view&&view.scope===scope&&view.pid===pid)return;
 view={scope,pid};
 if(owner&&role==='staff'&&isPortalViewActive('overview'))render();
});
function wipe(){
 for(const key of Object.keys(traffic))delete traffic[key];
 epoch++;owner=role=view=null;host.replaceChildren();document.querySelector('#member-waiting')?.close();document.querySelector('#overview-tabs .care60-scope')?.parentElement.replaceChildren();invalidateShared('today:');
}
client.auth.onAuthStateChange((event,s)=>{
 if(event==='SIGNED_OUT'||event==='USER_UPDATED'||(owner&&owner!==s?.user?.id))wipe();
});
function go(key,admin){
 const id=owner;
 nav('work');
 const launch=()=>{
  if(!id||id!==owner||!isPortalViewActive('work'))return true;
  if(key==='houses'||key==='members'){
   const trigger=document.querySelector(key==='houses'?'[data-admin-house-requests]':'[data-admin-requests]');
   if(!trigger||!trigger.onclick)return false;
   trigger.click();
  }else if(admin){
   const panel=document.querySelector('.prb-follow');
   if(!panel)return false;
   panel.dispatchEvent(new CustomEvent('prb-filter',{detail:key}));
  }else{
   const task=document.querySelector('[data-field200-host] [data-task="'+CSS.escape(key)+'"]');
   if(!task)return false;
   task.click();
  }
  return true;
 };
 if(launch())return;
 const obs=new MutationObserver(()=>{if(launch())obs.disconnect()});
 obs.observe(document.querySelector('[data-portal-panel="work"]'),{subtree:true,childList:true});
 setTimeout(()=>obs.disconnect(),12000);
}
const labels={open:'งานที่ยังไม่ปิด',ncd:'ผล NCD เสี่ยงขึ้นไป (35+)',elderly:'ผู้สูงอายุ 9 ด้าน',child:'พัฒนาการต้องประเมินต่อ','growth:needs_followup':'โภชนาการควรติดตาม','growth:monitor':'โภชนาการเฝ้าระวัง','growth:reference_unavailable':'นอกช่วงกราฟ'};
// Position in today-icons-3d.webp. The picture is decorative; the text label carries the meaning.
const icons={houses:0,members:1,open:2,ncd:3,elderly:4,elderly9:4,child:5,child_development:5,growth:6,'growth:needs_followup':6,'growth:monitor':6,'growth:reference_unavailable':7};
function decorate(b,key,n){
 b.classList.toggle('zero',!(Number(n)>0));
 if(!Object.hasOwn(icons,key))return;
 const i=document.createElement('i');i.className='icon3d';i.setAttribute('aria-hidden','true');
 i.style.backgroundPositionX=icons[key]/7*100+'%';b.classList.add('has-icon');b.append(i);
}
function tile(parent,text,n,action){
 const b=document.createElement('button'),t=document.createElement('span'),v=document.createElement('strong');
 b.type='button';t.textContent=text;v.textContent=Number(n).toLocaleString('en')+' คน ›';b.append(t,v);b.onclick=action;parent.append(b);
 return v;
}
async function quota(box,force=false){
 if(!box.isConnected)return;
 const key='today:usage:'+owner;
 if(force)invalidateShared(key);
 const {data,error}=await sharedCall(key,()=>client.rpc('admin_usage_v227'),300000);
 if(!box.isConnected)return;
 if(error)throw error;
 const q=data?.latest,prev=data?.previous;
 const current=q&&q.cycle_start<=today()&&today()<q.cycle_end;
 const remains=current?Math.max(0,5-q.egress):0;
 const days=current?Math.max(1,(Date.parse(q.cycle_end)-Date.parse(today()))/86400000-1):1;
 const stale=!current||q.observed!==today();
 document.dispatchEvent(new CustomEvent('prb:budget',{detail:{stale,low:current&&q.egress>=4}}));
 const warn=current&&Math.max(q.egress/5,q.cached/5,q.db_gb/.5)>=.7;
 const lastDay=prev&&q.observed!==prev.observed?Math.round(1000*(q.egress-prev.egress)/((Date.parse(q.observed)-Date.parse(prev.observed))/86400000)):null;
 const target=Math.floor(Math.max(0,remains-1)*1000/days);

 box.innerHTML='<summary></summary><div class="meters"></div><p class="hint"></p><p class="history"></p><p class="measure"></p><p>ใช้ยอดรวมทุกโครงการจาก Usage · ฐานข้อมูลใช้โครงการพระบาท พลัส · อัปเดตด้วยมือ ไม่ใช่ยอดสด</p><a target="_blank" rel="noopener noreferrer" href="https://supabase.com/dashboard">เปิด Supabase → Usage</a><form><label>เริ่มรอบ<input name="start" type="date" required></label><label>สิ้นรอบ<input name="end" type="date" required></label><label>Egress (GB)<input name="egress" type="number" inputmode="decimal" step="0.001" min="0" required></label><label>Cached (GB)<input name="cached" type="number" inputmode="decimal" step="0.001" min="0" required></label><label>ฐานข้อมูล (GB)<input name="db" type="number" inputmode="decimal" step="0.001" min="0" required></label><button>บันทึกยอดวันนี้</button></form><p role="status"></p>';
 const title=box.querySelector('summary');
 const high=lastDay!==null&&lastDay>target;
 title.textContent='Supabase Free · '+(stale?'กรุณาอัปเดตยอด':warn?'ใกล้ถึงโควตา':high?'ใช้เกินงบเฉลี่ย':'Egress เหลือประมาณ '+remains.toFixed(3)+' GB')+(q?' · ยอด '+q.observed:'');
 if(stale||warn||high)title.className='warn';
 if(q){
  for(const [name,v,max] of [['Egress',q.egress,5],['Cached Egress',q.cached,5],['ฐานข้อมูล',q.db_gb,.5]]){
   const item=document.createElement('div'),bar=document.createElement('progress');
   item.textContent=name+' '+v+' / '+max+' GB';bar.max=max;bar.value=v;bar.setAttribute('aria-label',name);item.append(bar);box.querySelector('.meters').append(item);
  }
  box.querySelector('.hint').textContent='รอบ '+q.cycle_start+' ถึง '+q.cycle_end+' · '+(stale?'ตรวจ Usage ก่อนงานใหญ่':'งบวันเต็มที่เหลือประมาณ '+target+' MB/วัน กันสำรอง 1 GB')+(q.egress>=4?' · เลื่อนงานเต็มชุดที่รอได้':'')+(lastDay!==null?' · เปลี่ยนเฉลี่ย '+lastDay+' MB/วัน':'');
  box.querySelector('.history').textContent='ขนาดที่ PostgreSQL วัดได้ '+(data.database_bytes/1e6).toFixed(1)+' MB · ประวัติงานอัตโนมัติ '+(data.cron_bytes/1e6).toFixed(1)+' MB · บันทึกตรวจสอบ '+(data.audit_bytes/1e6).toFixed(1)+' MB';
 }
 const meter=()=>{const stats=traffic;box.querySelector('.measure').textContent='เฉพาะแท็บนี้ · ขนาดที่อ่านได้จาก HTTP ไม่ใช่ยอด Usage · '+(Object.entries(stats).map(([k,v])=>k+' '+v.n+' ครั้ง '+Math.round(v.bytes/1000)+' KB'+(v.missing?' (ไม่ทราบขนาด '+v.missing+' ครั้ง)':'')).join(' • ')||'ยังไม่มีตัวอย่าง')};
 meter();box.ontoggle=meter;
 const form=box.querySelector('form'),f=form.elements;
 if(current){f.start.value=q.cycle_start;f.end.value=q.cycle_end;}
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!confirm('ยืนยันบันทึกยอดวันนี้จากหน้า Usage สำหรับแอดมินทุกคน?'))return;
  const b=form.querySelector('button');b.disabled=true;
  try{
   const r=await client.rpc('admin_usage_v227',{p_start:f.start.value,p_end:f.end.value,p_egress:Number(f.egress.value),p_cached:Number(f.cached.value),p_db:Number(f.db.value)});
   if(r.error)throw Error();
   await quota(box,true);
   box.querySelector('[role=status]').textContent='บันทึกแล้ว';
  }catch{box.querySelector('[role=status]').textContent='บันทึกไม่ได้ ตรวจวันที่รอบบัญชีและยอดอีกครั้ง'}
  finally{b.disabled=false}
 };
}
async function pending(){
 const box=host.querySelector('.pending');
 if(!box||!owner)return;
 try{await queuePanel(box,client,owner);box.classList.toggle('empty',/ 0 รายการ/.test(box.querySelector('summary')?.textContent||''))}catch{box.textContent='ตรวจคิวไม่ได้ กรุณาเปิดใช้พื้นที่จัดเก็บในเบราว์เซอร์'}
}
for(const ev of ['online','offline'])window.addEventListener(ev,pending);
document.addEventListener('prb:pending',pending);
function group(name,title,hint){
 const g=document.createElement('div'),h=document.createElement('h3'),t=document.createElement('div');
 g.className='group';g.dataset.group=name;h.textContent=title;t.className='tiles';g.append(h);
 if(hint){const p=document.createElement('p');p.textContent=hint;g.append(p);}
 g.append(t);return g;
}
function doneLine(parent,text){const e=document.createElement('p');e.className='done';e.textContent=text;parent.append(e);}
// Open work already loaded by the care dashboard; pressing a card presses its button there.
function renderTodo(){
 const g=host.querySelector('[data-group=todo]'),raw=document.querySelector('#stats .care60[data-today]')?.dataset.today;
 if(!g)return;
 g.hidden=!raw;if(!raw)return;
 const d=JSON.parse(raw),box=g.querySelector('.tiles'),fmt=n=>Number(n||0).toLocaleString('en');
 box.replaceChildren();g.querySelectorAll('.done').forEach(e=>e.remove());
 const press=s=>()=>document.querySelector('#stats .care60 '+s)?.click(),done=[];
 for(const [icon,label,n,unit,note,button,ok] of [
  ['ncd','ยังไม่ได้คัดกรอง NCD',d.due,'คน','จากเป้าหมาย '+fmt(d.targets)+' คน','[data-care60-health=due]','คัดกรอง NCD ครบเป้าหมาย'],
  ['houses','พิกัดบ้านที่ต้องตรวจ',d.review,'หลัง','ไม่มีพิกัด '+fmt(d.missing)+' หลัง','[data-care60-open=houses]','พิกัดบ้านครบ']
 ]){
  if(!(Number(n)>0)&&!(icon==='houses'&&Number(d.missing)>0)){done.push(ok);continue;}
  const v=tile(box,label,n,press(button));v.textContent=fmt(n)+' '+unit+' ›';
  const s=document.createElement('small');s.textContent=note;v.after(s);
  decorate(v.parentElement,icon,n);
 }
 if(done.length)doneLine(g,'✓ '+done.join(' · '));
 const all=host.querySelector('.all-cases');
 if(all){all.hidden=!(Number(d.cases)>0);all.textContent='ดูเคสติดตามทั้งหมดในระบบ '+fmt(d.cases)+' เคส ›';all.onclick=press('[data-care60-followup]');}
}
document.addEventListener('phc:care-overview-rendered',renderTodo);
async function render(){
 const id=++epoch,p=await getSharedProfile(client);
 if(id!==epoch||!isPortalViewActive('overview')||!p?.active)return;
 owner=p.user_id;role=p.role;
 const admin=p.role==='admin',simple=!admin;
 if(p.role==='staff')view??=savedView();
 const at=p.role==='staff'?view:{scope:'self',pid:null};
 host.innerHTML='<section><h2></h2><p class="scope"></p><div class="tiles"></div><p class="updated" role="status"></p><button type="button" class="reload">ตรวจยอดใหม่</button></section><details class="pending"></details>'+(admin?'<details class="usage"><summary>ตรวจโควตา Supabase Free…</summary></details>':'');
 const $=s=>host.querySelector(s);
 $('.pending').dataset.owner=owner;pending();
 if(admin){const box=$('.usage');quota(box).catch(()=>box.textContent='อ่านยอดโควตาไม่ได้ กรุณาตรวจหน้า Usage')}
 $('h2').textContent=admin?'ศูนย์ติดตามงาน':'งานที่ต้องทำ';
 if(simple)$('section').classList.add('simple');else $('section').classList.add('grouped');
 const key=admin?'today:admin:'+owner+':'+today():'report-snapshot:field:'+at.scope+':'+(at.pid??'');
 const childKey='today:child:'+at.scope+':'+(at.pid??'');
 $('.reload').onclick=()=>{invalidateShared(key);invalidateShared(childKey);if(admin){invalidateShared('admin-work-member-v2109');invalidateShared('today:member-waiting:');}render()};
 $('.updated').textContent='กำลังอ่านยอดสรุป…';
 try{
  const {data:shared,error}=await sharedCall(key,()=>admin?client.rpc('admin_today_v227'):client.rpc('report_snapshot_v2033',{p_report_key:'field',p_scope:at.scope,p_owner_pid:at.pid}),admin?300000:60000);
  if(id!==epoch||owner!==p.user_id)return;
  if(error||!shared)throw Error();
  const data={...shared};
  if(admin){
   // pending_members also counts requests sent back for correction. Only the list the card
   // opens needs a decision, so count that list (same cache key as the work page).
   const queue=await sharedCall('admin-work-member-v2109',()=>client.rpc('admin_pending_member_requests_v2109'),120000).catch(()=>null);
   if(id!==epoch||owner!==p.user_id)return;
   const open=Number(data.pending_members)||0,known=!queue?.error&&Array.isArray(queue?.data);
   if(known)data.pending_members=queue.data.length;
   const waiting=known?Math.max(0,open-queue.data.length):0;
   $('.scope').remove();
   const ask=group('ask','รออนุมัติ'),todo=group('todo','ยังไม่ได้ทำ'),follow=group('follow','ผลที่ต้องติดตาม','งานที่ยังไม่ปิดนับทุกช่วงเวลา · ผลอื่นนับเฉพาะไตรมาสนี้');
   todo.hidden=true;$('.tiles').replaceWith(ask,todo,follow);
   const none=[],clear=[];
   for(const [key,label,n,name] of [['members','ตรวจคำขอสมาชิก',data.pending_members,'สมาชิก'],['houses','ตรวจคำขอบ้าน',data.pending_houses,'บ้าน']]){
    if(!(Number(n)>0)){none.push(name);continue;}
    const v=tile(ask.querySelector('.tiles'),label,n,()=>go(key,true));v.textContent=Number(n).toLocaleString('en')+' คำขอ ›';
    decorate(v.parentElement,key,n);v.parentElement.classList.add('lead');
   }
   if(none.length)doneLine(ask,'✓ ไม่มีคำขอ'+none.join('และ')+'ค้าง');
   if(waiting){const e=document.createElement('button');e.type='button';e.className='waiting';e.textContent='ส่งกลับแก้ไขหรือรอลง JHCIS '+waiting.toLocaleString('en')+' คำขอ ›';
    e.onclick=()=>openWaitingRequests(()=>sharedCall('today:member-waiting:'+owner,()=>client.rpc('admin_waiting_member_requests_v2262'),120000));ask.append(e);}
   for(const [k,label] of Object.entries(labels)){
    const n=data.stats?.[k]||0;if(!n){clear.push(label);continue;}
    decorate(tile(follow.querySelector('.tiles'),label,n,()=>go(k,true)).parentElement,k,n);
   }
   if(clear.length)doneLine(follow,'✓ ไม่พบ: '+clear.join(', '));
   const all=document.createElement('button');all.type='button';all.className='all-cases';all.hidden=true;follow.append(all);
   renderTodo();
  }else{
   $('.scope').textContent=viewText[at.scope];
   const done=[];
   // The dated snapshot misses child results saved since, and counts work done outside the
   // quarter as open. Use the live count behind the child list, only when children are pending.
   if((data.tasks||[]).some(x=>['growth','child_development'].includes(x.task_type)&&Number(x.due)+Number(x.partial)>0)){
    const live=await sharedCall(childKey,()=>client.rpc('child_report_summary_v243',{p_scope:at.scope,p_owner_pid:at.pid}),60000).catch(()=>null);
    if(id!==epoch||owner!==p.user_id)return;
    if(!live?.error&&Array.isArray(live?.data))data.tasks=data.tasks.map(x=>({...x,...live.data.find(r=>r.task_type===x.task_type)}));
   }
   for(const x of data.tasks||[]){
    if(!(Number(x.due)+Number(x.partial)>0)){if(Number(x.target)>0)done.push(x.task_label);continue;}
    const v=tile($('.tiles'),x.task_label,0,()=>{
     if(['ncd','elderly9'].includes(x.task_type)){
      window.PHCSetHealthIntentV2058?.({filter:x.task_type==='ncd'?'due':'elderly_due'});
      nav('health');
     }else{
      // The dashboard's own list follows the chosen scope.
      const list=document.querySelector('#stats [data-child-task="'+CSS.escape(x.task_type)+'"]');
      if(list)list.click();else if(p.role==='staff')nav('work');else go(x.task_type,false);
     }
    });
    const left=Number(x.due)+Number(x.partial);
    v.textContent=left+' งาน ›';
    decorate(v.parentElement,x.task_type,left);
    if(left>0&&!host.querySelector('.tiles .lead'))v.parentElement.classList.add('lead');
   }
   if(data.tasks?.length){
    $('.tiles').classList.toggle('many',$('.tiles').childElementCount>2);
    if(!$('.tiles').childElementCount)$('.scope').textContent='ไม่มีงานคัดกรองค้าง';
    if(done.length){const e=document.createElement('p');e.className='done';e.textContent='✓ ครบแล้ว: '+done.join(', ');$('.tiles').after(e);}
   }
   if(!data.tasks?.length)$('.scope').textContent='ยังไม่มียอดสรุปในขอบเขตนี้ · เปิดงานสุขภาพเพื่อตรวจรายการ';
  }
  const read=data.as_of||data.snapshot_generated_at||data.fetched_at;
  $('.updated').textContent=read?'ข้อมูล ณ '+stamp(read):'อ่านสรุปเมื่อ '+stamp(new Date());
 }catch{if(id===epoch)$('.updated').textContent='ยังโหลดสรุปไม่ได้ ตรวจการเชื่อมต่อหรือเปิดเมนูงานโดยตรง'}
}
bindPortalActivation('overview',render);
