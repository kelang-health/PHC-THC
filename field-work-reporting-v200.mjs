import { mountAdminCommunitySummary } from './admin-community-summary-v2228.mjs?v=2.0.309';
import { mountVolunteerProgress } from './volunteer-progress-v289.mjs?v=2.0.309';
import { EXPORT_DATASETS, validExportRange, fetchExportDatasets } from './field-export-v2189.mjs?v=2.0.189';
import { openFollowupCenter } from './screening-followup-center-v2213.mjs?v=2.0.309';
import { getSharedSupabase, getSharedProfile, sharedCall, bindPortalActivation, isPortalViewActive } from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const VERSION=document.querySelector('meta[name="phc-release"]')?.content||'2.0.243';
const PAGE_SIZE=50;
let supabase=null,profile=null,scope='self',ownerPid=null,staffVolunteers=[],loading=false,observer=null,lastDashboard=null,loadEpochV2040=0;
const $=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v||0).toLocaleString('th-TH');
const pct=v=>Number(v||0).toFixed(1)+'%';
const fmtDate=v=>{if(!v)return'—';try{return new Date(v).toLocaleDateString('th-TH',{year:'numeric',month:'short',day:'numeric'});}catch{return String(v)}};
const snapshotLabel=v=>{if(!v)return'';try{return ` · ข้อมูล ณ ${new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'})} น.`}catch{return''}};
const dateTimeLabel=v=>{if(!v)return'—';try{return new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'})+' น.'}catch{return String(v)}};
function renderNcdActivityV2176(d){
  if(!d.ncd_activity)return '';
  if(d.ncd_integrity?.passed!==true)return '<p class="field200-data-state bad">รายงาน NCD ยังไม่ผ่านการตรวจสอบยอด</p>';
  const series=(label,rows,key)=>`<details class="field200-panel"><summary>${esc(label)}</summary><div class="table-wrap"><table class="field200-table"><thead><tr><th>ช่วงวันรับบริการ</th><th>คัดกรองแล้ว (คน)</th><th>เปลี่ยนจากช่วงก่อน (คน)</th></tr></thead><tbody>${rows.map((r,i)=>{const delta=i?Number(r.people)-Number(rows[i-1].people):null;return `<tr><td>${esc(fmtDate(r[key]))}</td><td>${num(r.people)}</td><td>${delta===null?'—':(delta>0?'+':'')+num(delta)}</td></tr>`}).join('')||'<tr><td colspan="3">ยังไม่มีผลงานในรอบนี้</td></tr>'}</tbody></table></div></details>`;
  return `<section data-ncd-activity-v2176><p class="field200-note">NCD ผ่านการตรวจสอบยอด · ${esc(dateTimeLabel(d.ncd_integrity.checked_at))} · นับคนไม่ซ้ำในแต่ละวัน/สัปดาห์ตามวันรับบริการ คนที่ตรวจซ้ำต่างช่วงอาจปรากฏหลายช่วง</p>${series('เปรียบเทียบ NCD รายวัน',d.ncd_activity.daily||[],'service_day')}${series('เปรียบเทียบ NCD รายสัปดาห์ (เริ่มวันจันทร์)',d.ncd_activity.weekly||[],'week_start')}</section>`;
}
function dashboardIntegrity(d){
  const n=v=>Number(v||0);
  const target=n(d.target_tasks),complete=n(d.complete_tasks),partial=n(d.partial_tasks),due=n(d.due_tasks);
  const totalOk=target===complete+partial+due;
  const taskIssues=(d.tasks||[]).filter(x=>n(x.target)!==n(x.complete)+n(x.partial)+n(x.due));
  const expected=target?Math.round((complete*100/target)*10)/10:0;
  const coverageOk=Math.abs(expected-n(d.coverage_percent))<0.11;
  return {ok:totalOk&&taskIssues.length===0&&coverageOk,totalOk,coverageOk,taskIssues,remaining:Math.max(0,target-complete),expected};
}
function dataFreshness(d){
  const cache=d.cache||{};
  const age=Number(cache.age_seconds||0);
  const stale=cache.fresh===false||cache.source==='local_stale';
  return {stale,age,source:String(cache.source||''),label:stale?'ข้อมูลสำรอง/อาจไม้ล่าสุด':age>0?`cache ${Math.ceil(age/60)} นาที`:'ข้อมูลล่าสุด'};
}

function injectStyle(){if($('#field-work-v200-style'))return;const s=document.createElement('style');s.id='field-work-v200-style';s.textContent=`
.field200-jobs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:9px;padding:12px}.field200-job{display:grid;grid-template-columns:46px minmax(0,1fr) auto;gap:1px 11px;align-items:center;min-height:72px;padding:9px 12px;border:1px solid #adcfc3;border-radius:14px;background:#fff;color:#17312d;font:inherit;text-align:start;cursor:pointer}.field200-job i{grid-row:1/3;width:46px;height:46px;background:url("./today-icons-3d.webp?v=2.0.253") 0 0/800% 100% no-repeat}.field200-job i.all{background:none;display:grid;place-items:center;font-style:normal;font-size:1.5rem;color:#0b6f60}.field200-job i.all::before{content:"☰"}.field200-job>span{display:contents;line-height:1.4}.field200-job b{grid-column:2/4;align-self:end;font-size:1.04rem;line-height:1.4}.field200-job>span>small{grid-area:2/2/3/4;align-self:start;line-height:1.45}.field200-job small{color:#3d5149}.field200-job>span>small.integrity{grid-area:4/1/5/4;color:#a23f34;font-weight:800}.field200-job small span{display:inline-block}.field200-job small [data-diseases],.field200-job small [data-diseases] span{display:block}.field200-job strong{grid-area:3/3;font-size:1.12rem;line-height:1.3}.field200-job progress{grid-area:3/1/4/3;width:100%;height:7px;accent-color:#12805f}.field200-job[aria-pressed=true]{border-color:#0b6f60;box-shadow:0 0 0 2px #0b6f60;background:#eaf6f1}.field200-job:focus-visible{outline:3px solid #ffb300;outline-offset:2px}.field200-job small em{font-style:normal;color:#8e2f25;font-weight:700}.field200-count{margin:0 12px 12px}:is([data-field-jobs],[data-volunteer-progress])>.field200-panel-head{flex-wrap:wrap;gap:2px 12px}:is([data-field-jobs],[data-volunteer-progress])>.field200-panel-head h3{flex:1 0 auto;max-width:100%}.field200 .field200-followup-summary{background:#fff8d2;border-color:#e3cf7a}.field200 .field200-followup-summary :is(small,p,strong){color:#5c4400}.field200-count summary{min-height:44px;display:flex;align-items:center;cursor:pointer;color:#0b6f60;font-weight:700}.field200-count summary::before{content:"＋";margin-inline-end:6px}.field200-count[open] summary::before{content:"－"}.field200-count p{margin:0;line-height:1.6;color:#3d5149}
.field200{display:grid;gap:14px}.field200-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap}.field200-head h2{margin:.1rem 0}.field200-head p{margin:.2rem 0;color:#60736d}.field200-scope{display:flex;gap:7px;padding:5px;background:#f3f8f6;border:1px solid #d0e1da;border-radius:14px}.field200-scope button{min-height:46px;border:0;border-radius:10px;background:transparent;padding:8px 13px;font:inherit;font-weight:900;color:#345b52}.field200-scope button.active{background:#0b6f60;color:#fff}.field200-owner{display:grid;gap:5px;font-weight:850;color:#385a52}.field200-owner select{min-height:48px;border:1px solid #cfe0d9;border-radius:12px;background:#fff;padding:8px 11px;font:inherit}.field200-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}.field200-kpi{padding:12px;border:1px solid #d6e5df;border-radius:15px;background:#fff}.field200-kpi small{display:block;color:#657972}.field200-kpi strong{display:block;font-size:1.45rem;margin-top:4px}.field200-kpi.warn strong{color:#9a6b12}.field200-kpi.bad strong{color:#a23f34}.field200-progress{padding:13px;border:1px solid #d2e2dc;border-radius:16px;background:#f8fbfa}.field200-progress-head{display:flex;justify-content:space-between;gap:12px;align-items:end}.field200-progress-head b{font-size:1.5rem;color:#0b6f60}.field200-bar{height:13px;background:#dfeae6;border-radius:99px;overflow:hidden;margin-top:9px}.field200-bar i{display:block;height:100%;background:#148a76;border-radius:inherit}.field200-note{padding:10px 12px;border-radius:12px;background:#f3f8f6;color:#5e726b;line-height:1.45}.field200-followup-summary{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px;border:1px solid #efc9c3;border-radius:16px;background:#fff8f7}.field200-followup-summary small{display:block;color:#7b615d}.field200-followup-summary strong{display:block;font-size:1.55rem;color:#9b4035;margin:3px 0}.field200-followup-summary p{margin:0;color:#6d5a56;font-size:.88rem;line-height:1.45}.field200-data-state{padding:10px 12px;border-radius:12px;border:1px solid #cfe0d9;background:#f8fbfa;color:#49665e;line-height:1.45}.field200-data-state.warn{border-color:#edcf91;background:#fff8e8;color:#765916}.field200-data-state.bad{border-color:#e6aaa2;background:#fff0ee;color:#8b3028}.field200-kpi small em{font-style:normal;color:#85958f}.field200-kpi .sub{display:block;margin-top:4px;color:#71837d;font-size:.78rem}.field200-row-mismatch{background:#fff7e5}.field200-row-mismatch small.integrity{color:#9a6b12;font-weight:850}.field200-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.field200-panel{border:1px solid #d6e5df;border-radius:16px;background:#fff;overflow:hidden}.field200-panel h3{margin:0}.field200-panel-head{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:12px 13px;border-bottom:1px solid #e2ece8}.field200-table{width:100%;border-collapse:collapse}.field200-table th,.field200-table td{padding:9px 10px;border-bottom:1px solid #edf2f0;text-align:left;vertical-align:top}.field200-table th{font-size:.82rem;color:#657871;background:#fbfdfc}.field200-table small{display:block;color:#71837d}.field200-pill{display:inline-flex;padding:4px 8px;border-radius:999px;font-size:.8rem;font-weight:900}.field200-pill.complete_late,.field200-pill.complete{background:#e5f5eb;color:#16613d}.field200-pill.partial,.field200-pill.due{background:#fff3d5;color:#7a5b10}.field200-pill.red{background:#fde7e3;color:#96372f}.field200-pill.orange{background:#fff0df;color:#8b4f0b}.field200-actions{display:flex;gap:8px;flex-wrap:wrap}.field200-actions button{min-height:45px}.field200-open{min-height:48px;padding:8px 10px;border:0;border-radius:10px;background:#edf7f3;color:#0b6f60;font-weight:900;cursor:pointer}.field200-empty{padding:18px;text-align:center;color:#71837d}.field200-modal{position:fixed;inset:0;z-index:7800;background:#0f2822a8;overflow:auto;padding:12px;display:flex;justify-content:center;align-items:flex-start}.field200-modal-card{width:min(980px,100%);margin:auto;background:#fff;border-radius:20px;padding:14px;box-shadow:0 25px 80px #0005}.field200-modal-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.field200-close{min-width:52px;min-height:52px;border:0;border-radius:12px;background:#eaf1ef;font-size:1.35rem}.field200-filters{display:flex;gap:7px;flex-wrap:wrap;margin:12px 0}.field200-filters select{min-height:46px;border:1px solid #bfd4cc;border-radius:10px;padding:7px 10px}.field200-load-more{display:block;margin:12px auto;min-height:48px}.field200-load-more[hidden]{display:none}.field200-followup{display:grid;gap:8px}.field200-followup article{padding:10px;border:1px solid #dbe8e3;border-radius:12px}.field200-followup article strong{display:block}.field200-followup article small{display:block;color:#6d817a;margin-top:3px}.field200-followup-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.field200-followup-actions button{min-height:48px}.field200-export-note{font-size:.84rem;color:#6b7e78}
@media(max-width:900px){.field200-kpis{grid-template-columns:1fr 1fr}.field200-grid{grid-template-columns:1fr}.field200-scope{width:100%;display:grid;grid-template-columns:repeat(3,1fr)}.field200-kpis .field200-kpi:first-child{grid-column:1/-1}.field200-table{min-width:680px}.field200-panel{overflow:auto}}@media(max-width:700px){.field200-panel{overflow:visible}.field200-panel .table-wrap{overflow:visible}.field200-table{display:block!important;width:100%!important;min-width:0!important}.field200-table thead{display:none}.field200-table tbody{display:grid;gap:10px}.field200-table tr{display:grid;padding:7px 10px;border:1px solid #d6e5df;border-radius:15px;background:#fff;box-shadow:0 5px 14px #17312d0b}.field200-table td{display:grid;grid-template-columns:minmax(104px,.8fr) minmax(0,1.2fr);gap:9px;align-items:start;padding:9px 3px;border-bottom:1px solid #edf2f0;white-space:normal;overflow-wrap:anywhere}.field200-table td:last-child{border-bottom:0}.field200-table td::before{content:attr(data-label);color:#61756e;font-size:.82rem;font-weight:850;line-height:1.35}.field200-table td[colspan]{display:block;text-align:center}.field200-table td[colspan]::before{display:none}.field200-open{width:100%;min-height:50px}.field200-modal{padding:0}.field200-modal-card{min-height:100svh;border-radius:0;padding:13px 10px max(22px,env(safe-area-inset-bottom))}.field200-close{min-width:52px;min-height:52px}.field200-followup-actions{display:grid;grid-template-columns:1fr 1fr}.field200-followup-actions button{min-height:52px}}
`;document.head.appendChild(s)}

async function loadProfile(){return getSharedProfile(supabase);}
function effectiveScope(){if(profile?.role==='admin')return'all';if(profile?.role==='staff')return['self','volunteer','community'].includes(scope)?scope:'self';return'self'}
function statusText(s){return({complete_late:'ครบแล้ว · นอกช่วง',complete:'เสร็จ',partial:'ทำบางส่วน',due:'คงเหลือ'})[s]||s}
function priorityText(p){return({red:'เร่งด่วน',orange:'ต้องติดตาม',yellow:'คงเหลือ',normal:'ปกติ'})[p]||p}
function followTypeText(t){return({child_development:'พัฒนาการเด็ก',mental_health:'สุขภาพจิต',elderly9:'ผู้สูงอายุ 9 ด้าน'})[t]||t}

function setVersion(){const e=$('.login-version');if(e)e.textContent=`Cloud v${VERSION}`}

function prepareMobileTableCards(root=document){
  root.querySelectorAll?.('.field200-table').forEach(table=>{
    const labels=[...table.querySelectorAll('thead th')].map(th=>String(th.textContent||'').trim());
    const apply=()=>table.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>{if(td.tagName==='TD'&&!td.hasAttribute('colspan'))td.dataset.label=labels[i]||''}));
    apply();
    const tbody=table.tBodies?.[0];
    if(tbody&&!tbody.dataset.mobileCardObserver){
      tbody.dataset.mobileCardObserver='1';
      new MutationObserver(apply).observe(tbody,{childList:true});
    }
  });
}

function fieldTasks(d){
  const tasks=[...(d.tasks||[])];
  const labels={growth:'น้ำหนัก/ส่วนสูง',child_development:'พัฒนาการเด็ก'};
  for(const [task_type,label] of Object.entries(labels)){
    const i=tasks.findIndex(x=>x.task_type===task_type);
    const stats=d.childField?.find(x=>x.task_type===task_type);
    const row={task_type,task_label:tasks[i]?.task_label||label,field:true,
      official:tasks[i],failed:!d.childField,target:0,complete:0,partial:0,due:0,late:0,...stats};
    row.percent=row.target?100*row.complete/row.target:0;
    if(i<0)tasks.push(row);else tasks[i]=row;
  }
  return tasks;
}
const JOB_ORDER=['ncd','growth','child_development','elderly9'],JOB_ICON={ncd:3,growth:6,child_development:5,elderly9:4};
// Diabetes and blood pressure have a target each: whoever already had one of them before the year is only checked for the other.
const diseases=x=>x.task_type==='ncd'&&x.dm_target!=null&&x.ht_target!=null&&!x.failed?`<span data-diseases><span>เบาหวาน ${num(x.dm_complete)} จาก ${num(x.dm_target)}</span><span>ความดัน ${num(x.ht_complete)} จาก ${num(x.ht_target)}</span></span>`:'';
// One short button per job. The same button chooses the job on the wide pages and opens the list of work elsewhere.
function jobButton(x,{choose=false,pressed=false}={}){
  const target=Number(x.target||0),complete=Number(x.complete||0),partial=Number(x.partial||0),due=Number(x.due||0),bad=target!==complete+partial+due,icon=JOB_ICON[x.task_type];
  return `<button type="button" class="field200-job" data-task="${esc(x.task_type)}"${choose?` aria-pressed="${pressed}"`:''}><i aria-hidden="true"${icon==null?' class="all"':` style="background-position:${icon*100/7}% 0"`}></i><span><b>${esc(x.task_label)}</b><small>${x.failed?'<em role="alert">โหลดยอดงานเด็กไม่สำเร็จ กรุณาลองใหม่</em>':target?`<span>เสร็จ ${num(complete)} จาก ${num(target)}</span> · <span>ค้าง ${num(partial+due)}</span>${partial?` <span>(ทำบางส่วน ${num(partial)})</span>`:''}`:'ไม่มีกลุ่มเป้าหมายในรอบนี้'}${x.late?` · ครบแล้วแต่นอกช่วง ${num(x.late)}`:''}${diseases(x)}</small>${bad?'<small class="integrity">ยอดไม่สมดุล กรุณาแจ้งเจ้าหน้าที่</small>':''}</span><strong>${target&&!x.failed?pct(complete*100/target):'—'}</strong><progress aria-hidden="true" value="${complete}" max="${target||1}"></progress></button>`;
}
function countNote(tasks){
  const old=tasks.filter(x=>x.official).map(x=>`${x.task_label} เสร็จ ${num(x.official.complete)} จาก ${num(x.official.target)}`);
  return `<details class="field200-count"><summary>วิธีนับงานเด็ก</summary><p>งานเด็กใช้เกณฑ์ภาคสนามไตรมาสนี้ ส่วนกล่องสรุปบนสุดใช้รายงานตามเกณฑ์เดิม ยอดจึงอาจไม่เท่ากัน ไม่เปลี่ยน KPI/HDC${old.length?`<br>ตามเกณฑ์เดิม: ${esc(old.join(' · '))}`:''}</p></details>`;
}
function renderDashboard(d){
  const tasks=fieldTasks(d).sort((a,b)=>(JOB_ORDER.indexOf(a.task_type)+9)%9-(JOB_ORDER.indexOf(b.task_type)+9)%9),wide=['all','community'].includes(effectiveScope());
  lastDashboard=d;const host=$('[data-field200-host]');if(!host)return;
  const assignment=d.assignment_summary||null;
  const fallbackPeople=Number(assignment?.fallback_people||0);
  const fallbackBlock=profile.role==='staff'&&effectiveScope()==='community'?`<button type="button" class="field200-open" data-field-unassigned>Staff ดูแลแทน ${num(fallbackPeople)} คน · ยังไม่มี อสม./บัญชีใช้งานที่รับผิดชอบ</button>`:'';
  const scopeTools=profile.role==='staff'?`<div><div class="field200-scope" role="group" aria-label="ขอบเขตรายงาน"><button type="button" data-field-scope="self" class="${scope==='self'?'active':''}">ของฉัน</button><button type="button" data-field-scope="volunteer" class="${scope==='volunteer'?'active':''}">ราย อสม.</button><button type="button" data-field-scope="community" class="${scope==='community'?'active':''}">ชุมชนของฉัน</button></div>${scope==='volunteer'?`<label class="field200-owner">เลือก อสม.<select data-field-owner>${staffVolunteers.map(v=>`<option value="${esc(v.volunteer_pid)}" ${Number(v.volunteer_pid)===Number(ownerPid)?'selected':''}>${esc(v.display_name)}</option>`).join('')}</select></label>`:''}</div>`:'';
  const integrity=dashboardIntegrity(d);
  const freshness=dataFreshness(d);
  const target=Number(d.target_tasks||0),complete=Number(d.complete_tasks||0),partial=Number(d.partial_tasks||0),due=Number(d.due_tasks||0);
  const remaining=integrity.remaining;
  const dataStateClass=!integrity.ok?'bad':freshness.stale?'warn':'';
  const dataStateText=!integrity.ok
    ?`ตรวจพบยอดไม่สมดุล: เป้าหมายต้องเท่ากับ เสร็จ + ทำบางส่วน + คงเหลือ${integrity.taskIssues.length?` · ผิด ${num(integrity.taskIssues.length)} ประเภทงาน`:''} ระบบไม่ควรใช้ยอดนี้ตัดสินผลงานจนกว่าจะ Refresh`
    :freshness.stale
      ?`กำลังแสดงข้อมูลสำรองที่อาจไม่ล่าสุด · ${freshness.label}`
      :`ตรวจสมการแล้วถูกต้อง · ${num(target)} = ${num(complete)} + ${num(partial)} + ${num(due)} งาน`;
  host.innerHTML=`<div class="field200">
<div class="field200-head"><div><p class="eyebrow">FIELD WORK & REPORTING CENTER</p><h2>ติดตามงาน อสม. และผลคัดกรอง</h2><p>${esc(d.scope_label)} · รอบข้อมูลเริ่ม ${esc(fmtDate(d.period_start))}${profile?.role==='admin'&&d.period_mode==='test'?' · โหมดทดสอบก่อน 1 ต.ค. 2569':''}</p><p>ข้อมูลสรุปล่าสุด ${esc(dateTimeLabel(d.fetched_at||d.snapshot_generated_at))}${d.snapshot_generated_at?` · Snapshot ${esc(dateTimeLabel(d.snapshot_generated_at))}`:''} · ${esc(freshness.label)}</p></div>${scopeTools}</div>
<section class="field-progress" aria-label="ผลคัดกรองตามเป้าหมาย"><strong>ทำแล้ว ${num(complete)} จาก ${num(target)} งาน</strong>${integrity.ok&&target>0?`<progress aria-label="งานคัดกรองที่เสร็จ" value="${complete}" max="${target}"></progress>`:''}</section>
<div class="field200-kpis">
  <article class="field200-kpi"><small>งานคัดกรองเป้าหมาย <em>(งาน)</em></small><strong>${num(target)}</strong><span class="sub">จำนวนงาน ไม่ใช่จำนวนคนไม่ซ้ำ</span></article>
  <article class="field200-kpi"><small>เสร็จสมบูรณ์ <em>(งาน)</em></small><strong>${num(complete)}</strong><span class="sub">งานเด็กนับตามเกณฑ์เดิม อาจไม่เท่ากับผลงานแต่ละงานด้านล่าง</span></article>
  <article class="field200-kpi warn"><small>ยังไม่เสร็จ <em>(งาน)</em></small><strong>${num(remaining)}</strong><span class="sub">ทำบางส่วน ${num(partial)} · ยังไม่เริ่ม ${num(due)}</span></article>
  <article class="field200-kpi"><small>ความสำเร็จ</small><strong>${pct(d.coverage_percent)}</strong><span class="sub">${num(complete)} / ${num(target)} งาน</span></article>
</div>
<div class="field200-progress"><div class="field200-progress-head"><div><small>Operational Task Completion</small><strong>${num(complete)} / ${num(target)} งาน</strong></div><b>${pct(d.coverage_percent)}</b></div><div class="field200-bar"><i style="width:${Math.min(100,Number(d.coverage_percent||0))}%"></i></div></div>
<section class="field200-followup-summary"><div><small>ผลคัดกรองที่พบความเสี่ยง ให้เฝ้าระวัง</small><strong>${num(d.followup_open)} เรื่อง</strong><p>ไม่ใช่งานค้าง และไม่นับรวมใน ${num(remaining)} งานที่ยังไม่เสร็จ${profile.role==='admin'?'':' ถ้าขึ้นว่าเร่งด่วนให้แจ้งเจ้าหน้าที่'}</p></div><button type="button" class="secondary" data-field-followup ${profile.role==='user'?'hidden':''}>ดูรายชื่อ</button></section>
<div class="field200-data-state ${dataStateClass}">${esc(dataStateText)}</div>
<div class="field200-note">งานคัดกรองและเรื่องที่ให้เฝ้าระวังเป็นคนละตัวเลข · คนหนึ่งคนอาจมีมากกว่า 1 งานคัดกรอง · ${esc(d.metric_note||'')}</div>
${renderNcdActivityV2176(d)}
${fallbackBlock}
<div class="field200-actions"><button type="button" class="primary" data-field-list>ดูรายการงาน</button><button type="button" class="secondary" data-field-export>ส่งออกผลงาน Excel</button></div>
${wide?`<section class="field200-panel" data-volunteer-progress><div class="field200-panel-head"><h3>ผลงานแต่ละงาน และราย อสม.</h3><small>หน่วย = งาน</small></div><div data-vp-tools></div><div class="table-wrap"><table class="field200-table"><thead><tr><th>อสม.</th><th>ชุมชน</th><th>เป้าหมาย (งาน)</th><th>เสร็จ (งาน)</th><th>บางส่วน</th><th>คงเหลือ</th><th>%</th><th>ระดับ</th><th></th></tr></thead><tbody data-vp-body></tbody></table></div></section>`
:`<section class="field200-panel" data-field-jobs><div class="field200-panel-head"><h3>ผลงานแต่ละงาน</h3><small>หน่วย = งาน · กดเพื่อดูรายการงาน</small></div><div class="field200-jobs">${tasks.map(x=>jobButton(x)).join('')||'<p class="field200-empty">ยังไม่มีงานเป้าหมาย</p>'}</div>${countNote(tasks)}</section>`}
${profile.role==='admin'?`<section class="field200-panel"><div class="field200-panel-head"><h3>ภาพรวมรายชุมชน</h3><small>หน่วย = งาน · เรียงจากความก้าวหน้าต่ำสุด</small></div><div class="table-wrap"><table class="field200-table"><thead><tr><th>ชุมชน</th><th>อสม.</th><th>เป้าหมาย (งาน)</th><th>เสร็จ (งาน)</th><th>บางส่วน</th><th>คงเหลือ</th><th>%</th><th></th></tr></thead><tbody>${(d.communities||[]).map(x=>`<tr><td><strong>${esc(x.community||'ไม่ระบุ')}</strong></td><td>${num(x.volunteers)}</td><td>${num(x.target)}</td><td>${num(x.complete)}</td><td>${num(x.partial)}</td><td>${num(x.due)}</td><td><strong>${pct(x.percent)}</strong></td><td><button class="field200-open" data-community="${esc(x.community||'')}">เจาะลง</button></td></tr>`).join('')||'<tr><td colspan="8" class="field200-empty">ไม่มีข้อมูล</td></tr>'}</tbody></table></div></section>`:''}
${!wide&&profile.role==='staff'?`<section class="field200-panel" data-volunteer-progress><div class="field200-panel-head"><h3>ผลงานราย อสม.</h3><small>หน่วย = งาน · เรียงจากร้อยละน้อยที่สุด</small></div><div data-vp-tools></div><div class="table-wrap"><table class="field200-table"><thead><tr><th>อสม.</th><th>ชุมชน</th><th>เป้าหมาย (งาน)</th><th>เสร็จ (งาน)</th><th>บางส่วน</th><th>คงเหลือ</th><th>%</th><th>ระดับ</th><th></th></tr></thead><tbody data-vp-body></tbody></table></div></section>`:''}
<p class="field200-export-note">Excel ไม่ส่งออกเลขบัตรประชาชน, HN, เบอร์โทร, ที่อยู่ หรือ LINE ID และใช้ขอบเขตสิทธิ์เดียวกับหน้าจอ</p>
</div>`;
  prepareMobileTableCards(host);
  mountAdminCommunitySummary(host,supabase,profile,d);
  $('[data-vp-jump]')?.remove();
  if(['admin','staff'].includes(profile.role))mountVolunteerProgress(host.querySelector('[data-volunteer-progress]'),{client:supabase,profile,dashboard:d,wide,tasks,jobButton,note:countNote(tasks),openWorkList});
  host.querySelector('[data-field-list]')?.addEventListener('click',()=>openWorkList({}));
  host.querySelector('[data-field-unassigned]')?.addEventListener('click',()=>openWorkList({assignment:'fallback'}));
  host.querySelector('[data-field-followup]')?.addEventListener('click',openFollowups);
  host.querySelector('[data-field-export]')?.addEventListener('click',exportXlsx);
  host.querySelectorAll('[data-field-jobs] [data-task]').forEach(b=>b.onclick=()=>openWorkList({task_type:b.dataset.task}));
  host.querySelectorAll('[data-community]').forEach(b=>b.onclick=()=>openWorkList({community:b.dataset.community}));
  host.querySelectorAll('[data-field-scope]').forEach(b=>b.onclick=async()=>{scope=b.dataset.fieldScope;if(scope==='volunteer'&&!ownerPid&&staffVolunteers.length)ownerPid=Number(staffVolunteers[0].volunteer_pid);try{localStorage.setItem('phc.field.scope',scope);localStorage.setItem('phc.care.scope',scope);if(ownerPid)localStorage.setItem('phc.care.volunteer',String(ownerPid));}catch{}document.dispatchEvent(new CustomEvent('phc:care-scope-changed',{detail:{scope,volunteer_pid:ownerPid,source:'field-report'}}));await load()});
  const owner=host.querySelector('[data-field-owner]');if(owner)owner.onchange=async()=>{ownerPid=Number(owner.value)||null;try{if(ownerPid)localStorage.setItem('phc.care.volunteer',String(ownerPid));}catch{}document.dispatchEvent(new CustomEvent('phc:care-scope-changed',{detail:{scope:'volunteer',volunteer_pid:ownerPid,source:'field-report'}}));await load()};
}

function openModal(title){const old=$('.field200-modal');old?.remove();const o=document.createElement('div');o.className='field200-modal';o.innerHTML=`<section class="field200-modal-card"><div class="field200-modal-head"><div><p class="eyebrow">FIELD WORK</p><h2>${esc(title)}</h2></div><button type="button" class="field200-close">×</button></div><div data-field-modal-body></div></section>`;document.body.append(o);o.querySelector('.field200-close').onclick=()=>o.remove();o.addEventListener('click',e=>{if(e.target===o)o.remove()});return o.querySelector('[data-field-modal-body]')}

async function openWorkList(filter={}){
  const body=openModal(filter.assignment==='fallback'?'รายการ Staff ดูแลแทน':'รายการงานตามสิทธิ์');
  body.innerHTML='<div class="field200-empty">กำลังโหลด…</div>';
  const rows=[];
  // Use only the already loaded dashboard for this account/scope, not person rows.
  const selectedCommunity=String(filter.community||'').trim();
  const communityOptions=[...new Set([...(lastDashboard?.communities||[]).map(x=>String(x.community||'').trim()),selectedCommunity]
    .filter(x=>x&&x!=='ยังไม่ระบุชุมชน'))].sort((a,b)=>a.localeCompare(b,'th'));
  if(selectedCommunity&&!communityOptions.includes(selectedCommunity))communityOptions.push(selectedCommunity);
  body.innerHTML=`<div class="field200-filters"><select data-filter-status><option value="">ทุกสถานะ</option><option value="pending">ค้างรวมบางส่วน</option><option value="due">ยังไม่ทำ</option><option value="partial">ทำบางส่วน</option><option value="complete">เสร็จ</option></select><select data-filter-task><option value="">ทุกประเภท</option><option value="ncd">NCD</option><option value="growth">น้ำหนัก/ส่วนสูง</option><option value="child_development">พัฒนาการเด็ก</option><option value="elderly9">ผู้สูงอายุ 9 ด้าน</option></select><select data-filter-community aria-label="ชุมชน"><option value="">ทุกชุมชนตามสิทธิ์</option>${communityOptions.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></div><div class="table-wrap"><table class="field200-table"><thead><tr><th>ประชาชน</th><th>บ้าน/ชุมชน</th><th>งาน</th><th>สถานะ</th><th>ความคืบหน้า</th><th>ระดับ</th><th>ล่าสุด</th></tr></thead><tbody data-field-list-body></tbody></table></div><button type="button" class="secondary field200-load-more" data-field-more hidden>โหลดรายการเพิ่ม</button><p class="field200-export-note" data-field-count>โหลดครั้งละ ${PAGE_SIZE} รายการ</p>`;
  prepareMobileTableCards(body);
  const status=body.querySelector('[data-filter-status]'),task=body.querySelector('[data-filter-task]');status.value=filter.status||'';task.value=filter.task_type||'';
  const community=body.querySelector('[data-filter-community]');community.value=selectedCommunity;
  const renderRows=()=>{body.querySelector('[data-field-list-body]').innerHTML=rows.map(r=>{const owner=r.assignment_status==='staff_fallback'?`<small class="assignment-fallback">${esc(r.assignment_label||'Staff ดูแลชั่วคราว')}</small>`:'';return `<tr><td><strong>${esc(r.display_name)}</strong><small>${num(r.age_years)} ปี</small></td><td>บ้าน ${esc(r.house_no||r.hcode)}<small>${esc(r.community||'—')}</small>${owner}</td><td>${esc(r.task_label)}</td><td><span class="field200-pill ${esc(r.status)}">${esc(statusText(r.status))}</span></td><td>${num(r.progress_percent)}%</td><td><span class="field200-pill ${esc(r.priority)}">${esc(priorityText(r.priority))}</span></td><td>${esc(fmtDate(r.last_activity_at))}</td></tr>`}).join('')||'<tr><td colspan="7" class="field200-empty">ไม่พบรายการ</td></tr>';};
  const more=body.querySelector('[data-field-more]'),count=body.querySelector('[data-field-count]');
  let requestEpoch=0;
  const loadPage=async(reset=false)=>{
    const epoch=reset?++requestEpoch:requestEpoch;
    if(reset){rows.length=0;body.querySelector('[data-field-list-body]').replaceChildren();count.textContent='กำลังโหลด…';more.hidden=true;}
    more.disabled=true;more.textContent='กำลังโหลด…';
    const args={p_scope:effectiveScope(),p_task_type:task.value,p_status:status.value,p_volunteer_pid:filter.volunteer_pid??null,p_community:community.value,p_assignment:filter.assignment||'all',p_owner_pid:ownerPid,p_limit:PAGE_SIZE,p_offset:rows.length};
    let data,error;
    try{
      const rpc=['ncd','elderly9'].includes(task.value)&&status.value!=='pending'?'field_work_list_v2033':'field_work_list_v243';
      ({data,error}=await supabase.rpc(rpc,args));
    }catch(e){error=e;}
    if(epoch!==requestEpoch||!body.isConnected)return;
    if(error||!Array.isArray(data)){
      if(!rows.length)body.querySelector('[data-field-list-body]').replaceChildren();
      count.textContent='โหลดรายชื่อไม่สำเร็จ';more.hidden=false;more.disabled=false;more.textContent='ลองใหม่';return;
    }
    rows.push(...(data||[]));more.hidden=(data||[]).length<PAGE_SIZE;more.disabled=false;more.textContent='โหลดรายการเพิ่ม';
    count.textContent=`แสดง ${num(rows.length)} ราย · โหลดครั้งละ ${PAGE_SIZE} ราย`;renderRows();
  };
  status.onchange=task.onchange=community.onchange=()=>loadPage(true);more.onclick=()=>loadPage();await loadPage(true);
}
async function openFollowups(){return openFollowupCenter(supabase,{scope:effectiveScope(),ownerPid:effectiveScope()==='volunteer'?ownerPid:null});}

async function exportXlsx(){
  const body=openModal('เลือกข้อมูลส่งออก Excel');
  body.closest('.field200-modal').classList.add('field200-export-modal');
  const card=body.closest('.field200-modal-card');card.setAttribute('role','dialog');card.setAttribute('aria-label','เลือกข้อมูลส่งออก Excel');card.querySelector('.field200-close').setAttribute('aria-label','ปิดหน้าส่งออก');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const year=Number(today.slice(0,4)),fyStart=`${Number(today.slice(5,7))>=10?year:year-1}-10-01`;
  body.innerHTML=`<form data-export-form style="display:grid;gap:14px"><p>เลือกเฉพาะงานและช่วงวันที่ที่ต้องการ รายการงานปัจจุบันรวมงานที่ยังไม่เริ่มและไม่กรองวันที่</p><fieldset style="display:grid;gap:10px"><legend>ประเภทข้อมูล</legend><label style="display:flex;gap:9px;align-items:center;min-height:44px"><input type="checkbox" name="summary" checked>สรุปแดชบอร์ดและผลงานรายพื้นที่ (ตามรอบรายงานเดิม)</label>${Object.entries(EXPORT_DATASETS).map(([k,d])=>`<label style="display:flex;gap:9px;align-items:center;min-height:44px"><input type="checkbox" name="dataset" value="${k}" ${k==='work'?'checked':''}>${esc(d.label)}</label>`).join('')}</fieldset><div class="field200-filters"><label>ตั้งแต่วันที่<input type="date" name="start" value="${esc(lastDashboard?.period_start||fyStart)}" required></label><label>ถึงวันที่<input type="date" name="end" value="${today}" required></label></div><label style="display:flex;gap:9px;align-items:center;min-height:44px"><input type="checkbox" name="details">รวมรายละเอียดรายด้าน บันทึก และรหัสอ้างอิงทั้งหมด</label><p>ผลสรุปการคัดกรองและค่าที่วัดได้ยังอยู่ในไฟล์ปกติ เลือกรายละเอียดเมื่อต้องการข้อมูลประกอบเพิ่มเติม</p><p data-export-error class="field200-export-status" role="status"></p><button type="submit" class="primary">ดาวน์โหลด Excel</button></form>`;
  const form=body.querySelector('[data-export-form]'),button=form.querySelector('[type="submit"]'),status=form.querySelector('[data-export-error]');
  const signature=()=>JSON.stringify([profile?.user_id,profile?.active,effectiveScope(),ownerPid,profile?.community,profile?.volunteer_pid]);
  form.onsubmit=async event=>{
    event.preventDefault();status.textContent='';status.dataset.tone='error';
    const options={keys:[...form.querySelectorAll('[name="dataset"]:checked')].map(e=>e.value),start:form.elements.start.value,end:form.elements.end.value,details:form.elements.details.checked};
    if((!options.keys.length&&!form.elements.summary.checked)||!validExportRange(options.start,options.end)){status.textContent='กรุณาเลือกประเภทข้อมูลและช่วงวันที่ให้ถูกต้อง';return;}
    const wantSummary=form.elements.summary.checked,dashboard=lastDashboard;
    if(wantSummary&&!dashboard){status.textContent='กรุณาโหลดหน้ารายงานก่อนส่งออกสรุป';return;}
    const captured=signature(),actor=await getSharedProfile(supabase);
    if(!actor?.active||actor.user_id!==profile?.user_id){status.textContent='กรุณาเข้าสู่ระบบใหม่';return;}
    const exportScope={userId:actor.user_id,role:actor.role,mode:effectiveScope(),ownerPid,community:actor.community,volunteerPid:actor.volunteer_pid};
    const isCurrent=()=>body.isConnected&&signature()===captured;
    button.disabled=true;button.textContent='กำลังสร้าง Excel…';
    try{
      const sheets=options.keys.length?await fetchExportDatasets(supabase,options,exportScope,isCurrent):[];
      if(wantSummary){
        sheets.unshift(['02_Community',dashboard.communities||[]],['03_VHV_Progress',dashboard.volunteers||[]]);
        sheets.unshift(['01_Dashboard',[{period_start:dashboard.period_start,period_mode:dashboard.period_mode,scope:dashboard.scope_label,target_tasks:dashboard.target_tasks,complete_tasks:dashboard.complete_tasks,partial_tasks:dashboard.partial_tasks,due_tasks:dashboard.due_tasks,coverage_percent:dashboard.coverage_percent,followup_open:dashboard.followup_open,followup_done:dashboard.followup_done,note:'ยอดสรุปตามรอบแดชบอร์ดเดิม ไม่ใช่ยอดเฉพาะช่วงวันที่ส่งออก'}]]);
      }
      const XLSX=await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');
      if(!isCurrent())throw new Error('บัญชีหรือขอบเขตเปลี่ยนแล้ว กรุณาส่งออกใหม่');
      const wb=XLSX.utils.book_new();
      const metadata=[{version:document.querySelector('meta[name="phc-release"]')?.content||VERSION,generated_at:new Date().toISOString(),scope:exportScope.mode,community:exportScope.community,owner_pid:exportScope.ownerPid,start:options.start,end:options.end,details:options.details,work_items_note:options.keys.includes('work')?'รายการงานปัจจุบันไม่กรองวันที่':'',date_timezone:'Asia/Bangkok'}];
      for(const [name,rows] of [['01_Export_Info',metadata],...sheets]){
        const clean=rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v&&typeof v==='object'?JSON.stringify(v):v])));
        XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(clean),name);
      }
      XLSX.writeFile(wb,`OSM-PHC_Field_Report_${options.start}_${options.end}.xlsx`);
      status.textContent=`ส่งออกแล้ว ${num(sheets.reduce((n,[,rows])=>n+rows.length,0))} รายการ`;status.dataset.tone='success';
    }catch(e){status.textContent='สร้าง Excel ไม่สำเร็จ: '+e.message;status.dataset.tone='error';}
    finally{button.disabled=false;button.textContent='ดาวน์โหลด Excel';}
  };
}

function ownsFieldLoadV2040(epoch){return epoch===loadEpochV2040&&isPortalViewActive('work');}
async function load(){
  if(!profile?.active||!isPortalViewActive('work'))return;const epoch=++loadEpochV2040;loading=true;
  const host=$('[data-field200-host]');if(host)host.innerHTML='<div class="field200-empty">กำลังอ่านผลสรุปล่าสุด…</div>';
  try{
    const rs=effectiveScope(),op=rs==='volunteer'?(ownerPid??null):null;let {data,error}=await sharedCall(`report-snapshot:field:${rs}:${op??''}`,()=>supabase.rpc('report_snapshot_v2033',{p_report_key:'field',p_scope:rs,p_owner_pid:op}),30000);
    if(!ownsFieldLoadV2040(epoch))return;
    if((error||!data)&&effectiveScope()!=='volunteer'){const legacy=await supabase.rpc('report_snapshot_v2031',{p_report_key:'field',p_scope:effectiveScope()});data=legacy.data;error=legacy.error;if(!ownsFieldLoadV2040(epoch))return;}
    if((error||!data)&&effectiveScope()!=='volunteer'){const live=await supabase.rpc('field_work_dashboard_v200',{p_scope:effectiveScope()});data=live.data;error=live.error;if(!ownsFieldLoadV2040(epoch))return;}
    if(error||!data)throw error||new Error('โหลดรายงานไม่สำเร็จ');
    let childField=null;
    try{
      const result=await supabase.rpc('child_report_summary_v243',{p_scope:rs,p_owner_pid:op});
      if(!result.error&&Array.isArray(result.data))childField=result.data;
    }catch{/* Keep unrelated snapshot rows available. */}
    if(!ownsFieldLoadV2040(epoch))return;
    data={...data,childField};
    if((profile?.role==='staff'&&effectiveScope()==='community')||profile?.role==='admin'){
      if(!ownsFieldLoadV2040(epoch))return;const a=await sharedCall(`assignment-summary-v2058:${effectiveScope()}:`,async()=>{let r=await supabase.rpc('assignment_summary_fast_v2058',{p_scope:effectiveScope(),p_owner_pid:null});if(r.error)r=await supabase.rpc('assignment_summary_v2033',{p_scope:effectiveScope(),p_owner_pid:null});return r;},300000);
      if(!ownsFieldLoadV2040(epoch))return;if(!a.error&&a.data)data={...data,assignment_summary:a.data};
    }
    if(ownsFieldLoadV2040(epoch))renderDashboard(data);
  }catch(e){if(ownsFieldLoadV2040(epoch)&&host)host.innerHTML=`<p class="error">${esc(e.message)}</p>`;}
  finally{if(epoch===loadEpochV2040)loading=false;}
}
async function enhance(){profile=await loadProfile();if(!profile?.active)return;if(profile.role==='staff'){try{const saved=localStorage.getItem('phc.care.scope')||localStorage.getItem('phc.field.scope');scope=['self','volunteer','community'].includes(saved)?saved:'self';ownerPid=Number(localStorage.getItem('phc.care.volunteer'))||null}catch{scope='self';ownerPid=null}const r=await sharedCall('staff-volunteer-scope-v2033',()=>supabase.rpc('staff_volunteer_scope_v2033'),300000);staffVolunteers=r.error?[]:(r.data||[]);if(ownerPid&&!staffVolunteers.some(v=>Number(v.volunteer_pid)===ownerPid))ownerPid=null;if(!ownerPid&&staffVolunteers.length)ownerPid=Number(staffVolunteers[0].volunteer_pid);if(scope==='volunteer'&&!ownerPid)scope='self'}else scope=profile.role==='admin'?'all':'self';const panel=$('[data-portal-panel="work"]');if(panel&&!panel.hidden)await load()}
async function syncSharedScope(event){if(profile?.role!=='staff'||event.detail?.source==='field-report')return;const next=['self','volunteer','community'].includes(event.detail?.scope)?event.detail.scope:'self';const nextOwner=Number(event.detail?.volunteer_pid)||ownerPid;if(scope===next&&ownerPid===nextOwner)return;scope=next;ownerPid=nextOwner;try{localStorage.setItem('phc.field.scope',scope);localStorage.setItem('phc.care.scope',scope);if(ownerPid)localStorage.setItem('phc.care.volunteer',String(ownerPid))}catch{}const panel=$('[data-portal-panel="work"]');if(panel&&!panel.hidden)await load()}
function start(){injectStyle();setVersion();bindPortalActivation('work',enhance);document.addEventListener('phc:portal-view-changed',e=>{if(e.detail?.view!=='work'){loadEpochV2040+=1;loading=false;}});document.addEventListener('phc:care-scope-changed',event=>{syncSharedScope(event).catch(()=>{})});document.addEventListener('phc:report-snapshot-refreshed',()=>{if(isPortalViewActive('work'))load().catch(()=>{});});}
export async function initFieldWorkReportingV200(url,key){if(window.__PHC_FIELD_WORK_V200__)return;window.__PHC_FIELD_WORK_V200__=true;supabase=await getSharedSupabase(url,key);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()}
