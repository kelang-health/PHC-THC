// Work per volunteer: all jobs together or one job, four levels, and a picture for LINE.
// One small answer holds every job, so all jobs together always equals the jobs added up.
import {LEVELS,level,makePeoplePicture} from './summary-picture-v279.mjs?v=2.0.310';
import {sharedCall} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v||0).toLocaleString('th-TH');
export const MAX_NAMES=40;
const css=`.vp289{display:grid;gap:12px;margin:14px}.vp289 label{display:grid;gap:5px;font-weight:700}.vp289 select{min-height:48px;padding:8px 10px;border:1px solid #adcfc3;border-radius:10px;font:inherit;background:#fff;max-width:100%}.vp289-pick{display:flex;gap:12px;flex-wrap:wrap}.vp289-levels{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.vp289-levels button{display:grid;gap:2px;min-height:64px;padding:8px 10px;border:2px solid var(--bar);border-radius:14px;background:var(--soft);color:var(--ink);font:inherit;text-align:left;cursor:pointer}.vp289-levels b{font-size:1.05rem}.vp289-levels small{color:#3d5149}.vp289-levels button[aria-pressed=true]{box-shadow:0 0 0 3px var(--bar)}.vp289 p{margin:0}.vp289 h4{margin:6px 0 0;font-size:1.08rem}.vp289 .field200-jobs{padding:0}.vp289 .field200-count{margin:0}.vp289-list{justify-self:start;min-height:48px}.vp289-pick:empty,.vp289 [hidden]{display:none}[data-volunteer-progress]{scroll-margin-top:84px}.vp289-jump{display:block;min-height:48px;margin:0 0 12px}.vp289-level{display:inline-block;padding:3px 10px;border-radius:20px;font-weight:700;white-space:nowrap}.vp289-make{justify-self:start;min-height:48px}.vp289-picture{display:grid;gap:12px;justify-items:center;padding:14px;border-radius:16px;background:#f5fbf8}.vp289-picture[hidden]{display:none}.vp289-picture img{width:min(100%,420px);height:auto;border-radius:14px;box-shadow:0 6px 20px #1c2b4a2e}.vp289-picture div{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}.vp289-picture button{min-height:48px}.vp289-picture [aria-pressed=true]{background:#126f61;color:#fff}.vp289-warn{padding:10px 14px;border-radius:12px;background:#fff4d6;color:#6b4a00;font-weight:700}@media(max-width:700px){.vp289-jump{width:100%}.vp289-pick label{width:100%}.vp289-levels{grid-template-columns:1fr 1fr}.vp289-make{justify-self:stretch}}`;

// Rows of the table. taskRows = [volunteer_pid, job, target, complete, partial]; no job = all jobs added up.
export function progressRows(volunteers,job,taskRows){
 const known=new Map((volunteers||[]).map(v=>[Number(v.volunteer_pid),v])),sums=new Map();
 for(const [pid,type,...n] of taskRows||[])if(!job||type===job){const t=sums.get(Number(pid))||[0,0,0];sums.set(Number(pid),t.map((v,i)=>v+Number(n[i]||0)));}
 const rows=[...sums].map(([pid,[target,complete,partial]])=>({pid,name:known.get(pid)?.display_name||'อสม. (รอรีเฟรชรายชื่อ)',community:known.get(pid)?.community||'',target,complete,partial}));
 // The real share decides the level: 89.96% shows as 90.0 but is not yet a pass.
 return rows.filter(r=>r.target>0).map(r=>({...r,due:r.target-r.complete-r.partial,share:r.complete*100/r.target,level:level(r.complete*100/r.target)}))
  .sort((a,b)=>a.share-b.share||String(a.name).localeCompare(String(b.name),'th'));
}

let keepFirst=null;
export function mountVolunteerProgress(panel,{client,profile,dashboard,wide,tasks=[],jobButton,note='',openWorkList}){
 if(!panel)return;
 if(!document.getElementById('vp289-style')){const s=document.createElement('style');s.id='vp289-style';s.textContent=css;document.head.append(s);}
 const admin=profile.role==='admin',body=panel.querySelector('[data-vp-body]'),tools=panel.querySelector('[data-vp-tools]');
 const communities=[...new Set((dashboard.volunteers||[]).map(v=>v.community).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'th'));
 let job='',community='',chosen='',taskRows=null,countedAt=null,kind='names',ticket=0;
 tools.innerHTML=wide?`<div class="vp289"><div class="vp289-pick">${admin?`<label>ชุมชน<select data-vp-community><option value="">ทุกชุมชน</option>${communities.map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>`:''}</div>
<div class="field200-jobs" data-vp-jobs role="group" aria-label="เลือกงาน"></div><p data-vp-basis></p><button type="button" class="secondary vp289-list" data-vp-list hidden></button>${note}
<h4 data-vp-title></h4><div class="vp289-levels" role="group" aria-label="เลือกดูตามระดับ"></div><p data-vp-status role="status"></p><button type="button" class="primary vp289-make" data-vp-make>ทำภาพส่ง LINE</button><div class="vp289-picture" data-vp-picture hidden></div></div>`
  :profile.role==='staff'?'<p class="field200-note">ดูทุกคนและทำภาพส่ง LINE ได้ที่ปุ่ม "ชุมชนของฉัน" ด้านบน</p>':'';
 const $=s=>tools.querySelector(s),box=$('[data-vp-picture]'),status=$('[data-vp-status]');
 const own=new Set((dashboard.volunteers||[]).map(v=>Number(v.volunteer_pid)));
 const inCommunity=()=>progressRows(dashboard.volunteers,job,taskRows).filter(r=>(wide||own.has(r.pid))&&(!community||r.community===community));
 const NAMES=Object.fromEntries(tasks.map(t=>[t.task_type,t.task_label]));
 // Buttons for the jobs. Without a chosen community they show the report's totals (every house); with one, the houses that have a volunteer.
 function drawJobs(){
  const group=$('[data-vp-jobs]'),add=(rows,o)=>rows.reduce((t,r)=>({...t,target:t.target+Number(r.target||0),complete:t.complete+Number(r.complete||0),partial:t.partial+Number(r.partial||0),due:t.due+Number(r.due||0)}),{...o,target:0,complete:0,partial:0,due:0});
  const list=community&&taskRows?tasks.map(t=>add(progressRows(dashboard.volunteers,t.task_type,taskRows).filter(r=>r.community===community),{task_type:t.task_type,task_label:t.task_label})):tasks,failed=list.some(t=>t.failed);  // a missing part is never added up as zero
  group.innerHTML=(list.length?jobButton({...add(list,{task_type:'',task_label:'รวมทุกงาน'}),failed},{choose:true,pressed:!job}):'')+list.map(t=>jobButton(t,{choose:true,pressed:job===t.task_type})).join('');
  group.querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>{const key=b.dataset.task;job=job===key?'':key;closePicture();draw();group.querySelector(`[data-task="${key}"]`)?.focus({preventScroll:true});});
  $('[data-vp-basis]').textContent=community?`ตัวเลขบนปุ่ม: เฉพาะ${community} นับบ้านที่มี อสม. ดูแล`:'ตัวเลขบนปุ่มนับทุกบ้าน รวมบ้านที่ยังไม่มี อสม. จึงอาจมากกว่ายอดราย อสม. รวมกัน';
  const open=$('[data-vp-list]');open.hidden=!job;open.textContent=job?`เปิดรายการงาน: ${NAMES[job]||''}`:'';open.onclick=()=>openWorkList({task_type:job,...(community?{community}:{})});
  $('[data-vp-title]').textContent=`ราย อสม. · ${job?NAMES[job]||'':'รวมทุกงาน'} · ร้อยละน้อยที่สุดก่อน`;
 }
 const closePicture=()=>{ticket++;if(box){box.hidden=true;box.replaceChildren();}};
 function draw(){
  // Choosing a job and opening its list work even while the volunteers' numbers are not there.
  if(wide)drawJobs();
  if(!taskRows)return;
  const all=inCommunity(),rows=chosen?all.filter(r=>r.level.key===chosen):all;
  body.innerHTML=rows.map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.community||'—')}</td><td>${num(r.target)}</td><td>${num(r.complete)}</td><td>${num(r.partial)}</td><td>${num(r.due)}</td><td><strong>${r.share.toFixed(1)}%</strong></td><td><span class="vp289-level" style="background:${r.level.soft};color:${r.level.ink}">${r.level.mark} ${r.level.label}</span></td><td><button type="button" class="field200-open" data-volunteer="${r.pid}">ดูงาน</button></td></tr>`).join('')||`<tr><td colspan="9" class="field200-empty">${chosen?'ไม่มี อสม. ในระดับนี้':'ไม่มีข้อมูล อสม.'}</td></tr>`;
  body.querySelectorAll('[data-volunteer]').forEach(b=>b.onclick=()=>openWorkList({volunteer_pid:Number(b.dataset.volunteer),task_type:job}));
  if(!wide)return;
  const levels=$('.vp289-levels');levels.innerHTML=LEVELS.map(l=>`<button type="button" data-level="${l.key}" aria-pressed="${chosen===l.key}" style="--bar:${l.color};--soft:${l.soft};--ink:${l.ink}"><b>${l.mark} ${l.label}</b><span>${num(all.filter(r=>r.level.key===l.key).length)} คน</span><small>${l.range}</small></button>`).join('');
  levels.querySelectorAll('button').forEach(b=>b.onclick=()=>{const key=b.dataset.level;chosen=chosen===key?'':key;closePicture();draw();levels.querySelector(`[data-level="${key}"]`)?.focus();});
  status.textContent=chosen?`แสดง ${num(rows.length)} จาก ${num(all.length)} คน · กดระดับเดิมอีกครั้งเพื่อดูทั้งหมด`:`อสม. ${num(all.length)} คน · กดที่ระดับเพื่อดูเฉพาะกลุ่ม`;
 }
 async function picture(){
  const mine=++ticket,all=inCommunity(),below=all.filter(r=>r.level.key!=='pass');
  // The short picture is offered only when it leaves someone out and still shows someone.
  const canShort=!chosen&&below.length>0&&below.length<all.length;if(kind==='short'&&!canShort)kind='names';
  const names=kind!=='none',rows=chosen?all.filter(r=>r.level.key===chosen):kind==='short'?below:all;
  if(!all.length){status.textContent='ไม่มีข้อมูลสำหรับทำภาพ';return;}
  if(names&&(!rows.length||rows.length>MAX_NAMES)){
   if(!rows.length){status.textContent='ไม่มี อสม. ในระดับนี้';return;}
   status.textContent=`มี ${num(rows.length)} คน ภาพหนึ่งใส่ชื่อได้ ${MAX_NAMES} คน กรุณาเลือกชุมชนหรือเลือกระดับก่อน`;return;
  }
  // The old picture and its share button go at once: one with names must not be sent after "without names" is chosen.
  const button=$('[data-vp-make]'),again=box.contains(document.activeElement),wait=document.createElement('p');
  wait.textContent='กำลังทำภาพ…';wait.setAttribute('role','status');box.replaceChildren(wait);box.hidden=false;button.disabled=true;
  try{
   const made=await makePeoplePicture({job,rows,all,names,passed:kind==='short'?all.length-below.length:0,filter:names?LEVELS.find(l=>l.key===chosen):null,scope:community||(admin?'ทุกชุมชน':profile.community||'ชุมชนของฉัน'),
    periodStart:dashboard.period_start,countedAt:countedAt||new Date().toISOString()});
   if(mine!==ticket||!box.isConnected)return;
   const file=new File([made.blob],`PRB_VHV_${job||'all'}_${new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'})}.png`,{type:'image/png'}),canShare=!!navigator.canShare?.({files:[file]});
   const make=(text,kind,fn)=>{const b=document.createElement('button');b.type='button';b.className=kind;b.textContent=text;b.onclick=fn;return b;};
   const kinds=document.createElement('div'),actions=document.createElement('div'),warn=document.createElement('p'),img=new Image();
   kinds.setAttribute('role','group');kinds.setAttribute('aria-label','เลือกแบบภาพ');
   for(const [value,text] of [...(canShort?[['short','เฉพาะคนที่ยังไม่ถึงเป้า']]:[]),['names',chosen?'มีชื่อ อสม.':'มีชื่อทุกคน'],['none','ไม่มีชื่อ']]){const b=make(text,'secondary',()=>{kind=value;picture();});b.setAttribute('aria-pressed',String(kind===value));kinds.append(b);}
   warn.className='vp289-warn';warn.textContent=names?'ภาพนี้มีชื่อและร้อยละของแต่ละคน ควรส่งในแชตส่วนตัว ถ้าส่งกลุ่มรวมให้เลือก "ไม่มีชื่อ"':'ภาพนี้ไม่มีชื่อบุคคล ส่งในกลุ่มรวมได้';
   // The file is ready before the tap: iPhone only opens the share sheet straight from a tap.
   if(canShare)actions.append(make('ส่งภาพเข้า LINE','primary',()=>navigator.share({files:[file]}).catch(e=>{if(e?.name!=='AbortError')status.textContent='เปิดหน้าส่งภาพไม่ได้ กรุณาบันทึกภาพแล้วแนบใน LINE';})));
   actions.append(make('บันทึกภาพ',canShare?'secondary':'primary',()=>{const a=document.createElement('a');a.href=made.url;a.download=file.name;document.body.append(a);a.click();a.remove();}));
   img.src=made.url;img.alt=made.alt;box.replaceChildren(kinds,warn,actions,img);if(again)kinds.querySelector('[aria-pressed=true]').focus({preventScroll:true});else box.scrollIntoView?.({block:'nearest'});
  }catch{if(mine===ticket){closePicture();status.textContent='สร้างภาพไม่สำเร็จ กรุณาลองใหม่';}}
  finally{if(mine===ticket||box.hidden)button.disabled=false;}
 }
 if(wide){
  // Other parts of the page add their own boxes above this one, so the button keeps itself first.
  const page=panel.closest('[data-portal-panel="work"]'),jump=document.createElement('button');
  jump.type='button';jump.className='secondary vp289-jump';jump.dataset.vpJump='';jump.textContent='ผลงานแต่ละงาน ราย อสม. และภาพส่ง LINE';
  jump.onclick=()=>{panel.scrollIntoView({block:'start'});$('[data-vp-jobs] button')?.focus({preventScroll:true});};
  keepFirst?.disconnect();page.prepend(jump);
  keepFirst=new MutationObserver(()=>{if(!jump.isConnected)keepFirst.disconnect();else if(page.firstElementChild!==jump)page.prepend(jump);});
  keepFirst.observe(page,{childList:true});
  $('[data-vp-make]').onclick=picture;
  if(admin)$('[data-vp-community]').onchange=e=>{community=e.target.value;closePicture();draw();};
 }
 async function load(){
  const say=text=>{body.innerHTML=`<tr><td colspan="9" class="field200-empty">${text}</td></tr>`;if(status)status.textContent='';};
  const lock=on=>tools.querySelectorAll('select,[data-vp-make]').forEach(e=>{e.disabled=on;});
  if(wide)drawJobs();lock(true);say('กำลังโหลดยอดของ อสม.…');
  try{
   // A failed answer throws, so it is not remembered.
   const data=await sharedCall(`field-volunteer-tasks-v289:${profile.user_id}`,async()=>{const r=await client.rpc('field_volunteer_tasks_v289');if(r.error||!Array.isArray(r.data?.rows))throw r.error||new Error('no rows');return r.data;},300000);
   if(!body.isConnected)return;
   taskRows=data.rows;countedAt=data.counted_at;lock(false);draw();
  }catch{
   if(!body.isConnected)return;
   say('โหลดยอดของ อสม. ไม่สำเร็จ <button type="button" class="secondary" data-vp-retry>ลองใหม่</button>');body.querySelector('[data-vp-retry]').onclick=load;
  }
 }
 load();
}
