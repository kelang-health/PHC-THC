import {FLAGS} from './prb-flags-v294.mjs?v=2.0.306';
import {mountVisits} from './daily-presence-v245.mjs?v=2.0.306';
import { openFollowupCenter } from './screening-followup-center-v2213.mjs?v=2.0.306';
import { getSharedSupabase, getSharedProfile, sharedCall, invalidateShared, bindPortalActivation, isPortalViewActive } from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
const VERSION=document.querySelector('meta[name="phc-release"]')?.content||'2.0.135';
let supabase=null,profile=null,observer=null,loading=false,scope='self',ownerPid=null,staffVolunteers=[],loadEpochV2040=0,careRefreshSerialV2216=0;
const $=(s,r=document)=>r.querySelector(s);
const num=v=>Number(v||0).toLocaleString('th-TH');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const snapshotLabel=v=>{if(!v)return'';try{return ` · ข้อมูล ณ ${new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'})} น.`}catch{return''}};
const SPECIAL_GROUP_V20135={
  disabled:{label:'ผู้พิการ',icon:7},
  homebound:{label:'ผู้สูงอายุติดบ้าน',icon:5,adl:'1B1281'},
  bedridden:{label:'ผู้สูงอายุติดเตียง',icon:6,adl:'1B1282'}
};
const houseKeyV20135=(pcucode,hcode)=>String(pcucode||'')+'|'+String(hcode||'');
function ageYearsV20135(birthDate){
  if(!birthDate)return null;
  const p=String(birthDate).slice(0,10).split('-').map(Number);
  if(p.length!==3||!p[0])return null;
  const today=String(new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'})).split('-').map(Number);
  let age=today[0]-p[0];if(today[1]<p[1]||(today[1]===p[1]&&today[2]<p[2]))age-=1;
  return age>=0?age:null;
}
function currentScopeLabelV20135(){
  const rs=roleScope();
  if(profile?.role==='admin')return'ทุกพื้นที่ตามสิทธิ์ Admin';
  if(profile?.role==='user')return'บ้านที่ฉันรับผิดชอบ';
  if(rs==='community')return'ชุมชนของฉัน';
  if(rs==='volunteer'){
    const v=staffVolunteers.find(x=>Number(x.volunteer_pid)===Number(ownerPid));
    return v?.display_name?'อสม. '+v.display_name:'ราย อสม. ที่เลือก';
  }
  return'บ้านที่ฉันรับผิดชอบ';
}
async function specialPeopleV20135(group,{search='',offset=0}={}){
  if(!SPECIAL_GROUP_V20135[group])throw new Error('SPECIAL_GROUP_INVALID');
  const {data,error}=await supabase.rpc('care_special_people_page_v2189',{
    p_group:group,p_scope:roleScope(),p_owner_pid:ownerPid??null,p_search:search,p_limit:31,p_offset:offset
  });
  if(error)throw error;return data||[];
}
function closeSpecialPeopleV20135(){document.querySelector('[data-care60-special-overlay]')?.remove();}
async function openSpecialPeopleV20135(group){
  const cfg=SPECIAL_GROUP_V20135[group];if(!cfg)return;
  closeSpecialPeopleV20135();
  const overlay=document.createElement('div');overlay.className='care60-special-overlay';overlay.dataset.care60SpecialOverlay='1';
  overlay.innerHTML=`<section class="care60-special-modal" role="dialog" aria-modal="true" aria-label="${esc(cfg.label)}"><div class="care60-special-modal-head"><div><small>${esc(currentScopeLabelV20135())}</small><h3 class="care60-pic-title">${picture(cfg.icon)} ${esc(cfg.label)}</h3><small data-special-count>กำลังโหลด…</small></div><button type="button" data-care60-special-close aria-label="ปิด">×</button></div><input class="care60-special-search" data-special-search type="search" placeholder="ค้นหาชื่อ / บ้าน / ชุมชน"><div class="care60-special-list" data-special-list></div><p data-special-error role="status"></p><button type="button" class="secondary" data-special-more hidden>โหลดอีก 30 คน</button><div class="care60-note">โหลดครั้งละ 30 คนตามสิทธิ์บัญชีและขอบเขตที่เลือก ค้นหาจากรายชื่อทั้งหมดในขอบเขต</div></section>`;
  overlay.addEventListener('click',e=>{if(e.target===overlay)closeSpecialPeopleV20135()});overlay.querySelector('[data-care60-special-close]').onclick=closeSpecialPeopleV20135;document.body.appendChild(overlay);
  const search=overlay.querySelector('[data-special-search]'),list=overlay.querySelector('[data-special-list]'),more=overlay.querySelector('[data-special-more]'),count=overlay.querySelector('[data-special-count]'),error=overlay.querySelector('[data-special-error]');
  const signature=()=>JSON.stringify([profile?.user_id,profile?.active,roleScope(),ownerPid]);
  const captured=signature();let rows=[],epoch=0,timer,loading=false;
  const current=ticket=>overlay.isConnected&&ticket===epoch&&signature()===captured;
  async function load(reset=false){
    if(!reset&&loading)return;
    const ticket=reset?++epoch:epoch;loading=true;more.disabled=true;error.textContent='';
    if(reset){rows=[];list.innerHTML='';count.textContent='กำลังโหลด…';more.hidden=true;}
    try{
      if(signature()!==captured)throw new Error('ขอบเขตเปลี่ยนแล้ว กรุณาปิดและเปิดรายชื่อใหม่');
      const page=await specialPeopleV20135(group,{search:search.value.trim(),offset:rows.length});
      if(!current(ticket))return;
      rows.push(...page.slice(0,30));more.hidden=page.length<=30;
      list.innerHTML=rows.map((p,i)=>`<article class="care60-special-person"><b>${i+1}. ${esc(p.display_name||'ไม่ระบุชื่อ')}</b><small>บ้าน ${esc(p.house_no||'—')} · หมู่ ${esc(p.moo||'—')} · ${esc(p.community||'—')}</small><small>${p.age_years!=null?'อายุ '+num(p.age_years)+' ปี · ':''}${group==='disabled'?'ทะเบียนผู้พิการ':'ADL ล่าสุด '+esc(p.adl_assessed_on||'ไม่ระบุวันที่')}</small></article>`).join('')||'<div class="care60-special-empty">ไม่พบรายชื่อในขอบเขตสิทธิ์ปัจจุบัน</div>';
      count.textContent=`แสดง ${num(rows.length)} คน${page.length>30?' · ยังมีรายการเพิ่มเติม':''}`;more.textContent='โหลดอีก 30 คน';
    }catch(e){if(overlay.isConnected&&ticket===epoch){error.textContent='โหลดรายชื่อไม่สำเร็จ: '+e.message;count.textContent=`แสดง ${num(rows.length)} คน`;more.hidden=false;more.textContent='ลองโหลดอีกครั้ง';}}
    finally{if(overlay.isConnected&&ticket===epoch){loading=false;more.disabled=false;}}
  }
  search.oninput=()=>{clearTimeout(timer);epoch++;loading=false;more.disabled=true;timer=setTimeout(()=>load(true),350);};
  more.onclick=()=>load();await load(true);
}

function injectStyle(){if($('#care-dashboard-v1860-style'))return;const s=document.createElement('style');s.id='care-dashboard-v1860-style';s.textContent=`
#stats.care60-host{display:block!important}#stats.care60-host[hidden]{display:none!important}.care60{display:grid;gap:14px;width:100%}.care60-head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap}.care60-head h2{margin:.15rem 0;font-size:1.35rem}.care60-head p{margin:.2rem 0 0;color:#60736d;line-height:1.45}.care60-scope{display:flex;gap:7px;padding:5px;border:1px solid #cfe0d9;border-radius:14px;background:#f3f8f6}.care60-scope button{min-height:48px;border:0;border-radius:11px;padding:8px 14px;background:transparent;color:#385a52;font:inherit;font-weight:900;cursor:pointer}.care60-scope button.active{background:#0b6f60;color:#fff}.care60-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}.care60-kpi{min-height:100px;border:1px solid #d5e4de;border-radius:16px;background:#fff;padding:13px;text-align:left;color:#17312d;font:inherit}.care60-kpi button{all:unset;display:block;width:100%;cursor:pointer}.care60-kpi small{display:block;color:#657872;line-height:1.25}.care60-kpi strong{display:block;margin-top:6px;font-size:1.55rem}.care60-progress{padding:13px 14px;border:1px solid #cfe0d9;border-radius:16px;background:#f7fbf9}.care60-progress-head{display:flex;justify-content:space-between;gap:12px;align-items:end}.care60-progress-head strong{font-size:1.2rem}.care60-progress-head b{font-size:1.4rem;color:#0b6f60}.care60-bar{height:14px;border-radius:99px;background:#dfeae6;overflow:hidden;margin-top:9px}.care60-bar i{display:block;height:100%;background:#148a76;border-radius:inherit}.care60-section{display:grid;gap:9px}.care60-section h3{margin:0;font-size:1.12rem}.care60-stage-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:9px}.care60-stage{min-height:118px;border:2px solid #d5e4de;border-radius:17px;background:#fff;padding:10px 8px;color:#17312d;font:inherit;text-align:center;cursor:pointer}.care60-stage .ico{display:block;font-size:1.8rem;line-height:1.1}.care60-stage strong{display:block;font-size:1.35rem;margin-top:5px}.care60-stage small{display:block;color:#60736d;margin-top:3px;line-height:1.25}.care60-special{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}.care60-special button{min-height:90px;padding:11px;border:1px solid #d5e4de;border-radius:15px;background:#fff;text-align:center;color:#17312d;font:inherit;cursor:pointer}.care60-special button:hover,.care60-special button:focus-visible{border-color:#0b6f60;box-shadow:0 0 0 2px rgba(11,111,96,.12)}.care60-special .ico{font-size:1.45rem}.care60-special strong{display:block;font-size:1.35rem;margin-top:3px}.care60-special small{display:block;color:#60736d}.child-progress{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0}
.child-progress button{font:inherit;font-weight:800;text-align:left;padding:14px;border-radius:16px;border:1px solid #bcded7;color:#115f58;background:#f3fcf9;cursor:pointer}
.child-progress button[data-child-task=child_development]{border-color:#cbd7ef;background:#f5f8ff;color:#304e90}
.child-progress small{display:grid;gap:5px;margin:6px 0;font-size:.95rem}
.child-progress strong{font-size:1.5rem}
.child-progress .child-result{color:#126642}
.child-progress .child-pending{color:#88400a}
.child-meter{background:#dce6e6;border-radius:8px;overflow:hidden}
.child-meter i{display:block;height:8px;background:currentColor}
@media(max-width:560px){.child-progress{grid-template-columns:1fr}}
.care60-next{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}.care60-next button{min-height:82px;border:1px solid #d5e4de;border-radius:15px;background:#fff8df;color:#5f4b13;font:inherit;font-weight:900;padding:10px;cursor:pointer}.care60-next button.bad{background:#fff0ed;color:#8b372d}.care60-next button.map{background:#eef6f3;color:#1c5f53}.care60-note{font-size:.86rem;color:#687b75;line-height:1.45}.care60-source{padding:10px 12px;border-radius:12px;background:#f3f8f6}.care60-section-head{display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap}.care60-section-head small{color:#687b75}.care60-hdc{padding:13px;border:1px solid #d9e5e0;border-radius:16px;background:#fbfdfc}.care60-ref-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.care60-ref-card{padding:11px;border:1px solid #d5e4de;border-radius:14px;background:#fff}.care60-ref-card small{display:block;color:#60736d;line-height:1.3}.care60-ref-card strong{display:block;margin-top:5px;font-size:1.08rem}.care60-ref-card b{display:block;margin-top:2px;color:#0b6f60;font-size:1.12rem}
.care60-special-overlay{position:fixed;inset:0;z-index:10040;background:rgba(16,38,34,.52);display:grid;place-items:center;padding:16px}.care60-special-modal{width:min(720px,100%);max-height:min(82vh,760px);overflow:auto;background:#fff;border-radius:20px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.24);display:grid;gap:11px}.care60-special-modal-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;position:sticky;top:-16px;background:#fff;padding:4px 0 8px;z-index:2}.care60-special-modal-head h3{margin:2px 0 0}.care60-special-modal-head h3 span{font-size:.9rem;color:#60736d}.care60-special-modal-head small{color:#60736d}.care60-special-modal-head button{width:44px;height:44px;border:0;border-radius:12px;background:#eaf3ef;color:#17312d;font-size:1.7rem;cursor:pointer}.care60-special-search{width:100%;min-height:46px;border:1px solid #cfe0d9;border-radius:12px;padding:9px 12px;font:inherit}.care60-special-list{display:grid;gap:8px}.care60-special-person{border:1px solid #dce8e3;border-radius:13px;padding:10px 12px;background:#fbfdfc}.care60-special-person b,.care60-special-person small{display:block}.care60-special-person small{margin-top:3px;color:#60736d;line-height:1.35}.care60-special-empty,.care60-special-loading{padding:24px;text-align:center;color:#60736d}.care60-owner{display:flex;align-items:center;gap:8px;width:100%;font-weight:850;color:#385a52}.care60-owner select{min-height:48px;min-width:260px;border:1px solid #cfe0d9;border-radius:12px;background:#fff;padding:8px 11px;font:inherit}.care60-next button small{display:block;margin-top:5px;font-weight:700;line-height:1.35}.care60-followup-modal{position:fixed;inset:0;z-index:5000;background:rgba(12,33,29,.46);display:grid;align-items:end;padding:14px}.care60-followup-sheet{width:min(720px,100%);max-height:min(82vh,760px);margin:0 auto;background:#fff;border-radius:22px 22px 16px 16px;box-shadow:0 18px 60px rgba(0,0,0,.25);display:grid;grid-template-rows:auto auto minmax(0,1fr);overflow:hidden;padding-bottom:max(10px,env(safe-area-inset-bottom))}.care60-followup-head{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:16px 16px 10px;border-bottom:1px solid #e1ebe7}.care60-followup-head h3{margin:0;font-size:1.12rem}.care60-followup-head button{border:0;background:#edf5f2;color:#245e53;border-radius:12px;min-width:44px;min-height:44px;font:inherit;font-weight:900;cursor:pointer}.care60-followup-count{padding:9px 16px;color:#637871;background:#f8fbfa;font-size:.88rem}.care60-followup-list{overflow:auto;padding:10px 14px 16px;display:grid;gap:9px}.care60-followup-card{border:1px solid #e2dfd8;border-left:5px solid #e1ae24;border-radius:14px;padding:11px 12px;background:#fff}.care60-followup-card.red{border-left-color:#c9382e;background:#fff8f7}.care60-followup-card.orange{border-left-color:#e18427;background:#fffaf3}.care60-followup-card strong{display:block;color:#213d37}.care60-followup-card small{display:block;color:#687b75;line-height:1.4;margin-top:4px}.care60-followup-empty{padding:28px 16px;text-align:center;color:#687b75}
@media(max-width:700px){.care60{gap:12px}.care60-head h2{font-size:1.25rem}.care60-scope{width:100%;display:grid;grid-template-columns:repeat(3,1fr)}.care60-scope button{min-height:56px;font-size:.95rem;padding:7px}.care60-owner{display:grid}.care60-owner select{width:100%;min-width:0}.care60-kpis{grid-template-columns:1fr 1fr}.care60-kpi{min-height:94px;padding:12px}.care60-kpi strong{font-size:1.5rem}.care60-stage-grid{grid-template-columns:1fr 1fr}.care60-stage{min-height:105px;font-size:1.02rem}.care60-stage:last-child{grid-column:1/-1}.care60-special{grid-template-columns:1fr 1fr 1fr}.care60-special article{padding:9px 5px}.care60-special small{font-size:.82rem}.care60-next{grid-template-columns:1fr}.care60-next button{min-height:68px;font-size:1.05rem}.care60-ref-grid{grid-template-columns:1fr 1fr}.care60-ref-card{min-height:88px}}
.care60-pic{display:inline-block;flex:none;width:48px;height:48px;background:url("./people-icons-3d.webp?v=2.0.306") 0 0/1100% 100% no-repeat}.care60-group.five .care60-pic{width:44px;height:44px}.care60-people{gap:5px!important;padding:13px 12px!important;border:1px solid #cfe2da!important;border-radius:17px!important;background:#fff!important}.care60-people h3,.care60-people p{margin:0!important}.care60-people [data-care-diagnosed]{display:grid;gap:5px}.care60-people h4{margin:7px 0 0!important;font-size:1.02rem;color:#17312d}.care60-group{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,5.6rem),1fr));gap:8px}.care60-group.five{grid-template-columns:repeat(auto-fit,minmax(min(100%,3.4rem),1fr));gap:5px}.care60-group.five>*{padding:8px 1px}.care60-group.five small{font-size:.84rem}.care60-group.five strong{font-size:1.02rem;overflow-wrap:normal;letter-spacing:-.03em}.care60-group>*{display:grid;justify-items:center;align-content:start;gap:1px;min-width:0;min-height:80px;margin:0;padding:7px 4px;border:1px solid #cfe2da;border-radius:15px;background:#fff;color:#17312d;font:inherit;text-align:center;overflow-wrap:anywhere}.care60-group>button{cursor:pointer}.care60-group>button:hover,.care60-group>button:focus-visible{border-color:#0b6f60;box-shadow:0 0 0 2px #0b6f6033}.care60-group>article{background:#f7faf9;border-style:dashed}.care60-pic-title{display:flex;align-items:center;gap:8px}.care60-group strong{font-size:1.3rem;line-height:1.3}.care60-group small{font-size:.88rem;line-height:1.35;color:#3d5149}.care60-people .care60-basis{font-size:.88rem;line-height:1.5;color:#4a5f58}
`;document.head.appendChild(s);}
function setVersion(){const e=$('.login-version');if(e)e.textContent=`Cloud v${VERSION}`;}
async function loadProfile(){return getSharedProfile(supabase);}
function roleScope(){if(profile?.role==='admin')return'all';if(profile?.role==='staff')return ['self','volunteer','community'].includes(scope)?scope:'self';return'self';}
function broadcastScope(){window.__PHC_CARE_SCOPE__=roleScope();document.dispatchEvent(new CustomEvent('phc:care-scope-changed',{detail:{scope:roleScope(),volunteer_pid:ownerPid,source:'care-dashboard'}}));}
async function loadStaffVolunteers(){if(profile?.role!=='staff')return[];const {data,error}=await sharedCall('staff-volunteer-scope-v2033',()=>supabase.rpc('staff_volunteer_scope_v2033'),300000);if(error)throw error;staffVolunteers=Array.isArray(data)?data:[];if(ownerPid&&!staffVolunteers.some(v=>Number(v.volunteer_pid)===Number(ownerPid)))ownerPid=null;if(!ownerPid&&staffVolunteers.length)ownerPid=Number(staffVolunteers[0].volunteer_pid);return staffVolunteers;}
function openPanel(name){const b=$(`#portal-nav [data-portal-view="${name}"]`);if(b&&!b.hidden){b.click();return true;}return false;}
function openHealth(filter='all',stage='',assignment='all'){broadcastScope();window.PHCSetHealthIntentV2058?.({filter,stage,assignment,search:''});openPanel('health');}
const followTypeText=v=>({ncd:'NCD',elderly9:'ผู้สูงอายุ 9 ด้าน',growth:'น้ำหนัก/ส่วนสูง',child_dev:'พัฒนาการเด็ก'}[String(v||'').toLowerCase()]||String(v||'ติดตาม'));
const followStatusText=v=>String(v||'')==='in_progress'?'กำลังติดตาม':'เปิดติดตาม';
const followPriorityText=v=>({red:'เร่งด่วน',orange:'ควรเร่งติดตาม',yellow:'ติดตาม'}[String(v||'').toLowerCase()]||String(v||''));
const followDate=v=>{if(!v)return'—';try{return new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'})+' น.'}catch{return String(v)}};
async function openFollowups(){return openFollowupCenter(supabase,{scope:roleScope(),ownerPid:roleScope()==='volunteer'?ownerPid:null});}

function metricRefCard(label,item){if(!item||item.target==null||item.result==null)return'';const p=Number(item.percentage||0);return `<article class="care60-ref-card"><small>${esc(label)}</small><strong>${num(item.result)} / ${num(item.target)}</strong><b>${Number.isFinite(p)?p.toFixed(1):'0.0'}%</b></article>`;}
import {openChildList} from './child-list-v239.mjs?v=2.0.306';
// Do not use the dated field snapshot for these operational counts. One
// scoped live aggregate backs both cards; the drill-down uses the same rules.
let childCountEpoch=0;
async function refreshChildCounts(host=$('#stats')){
  if(!host?.isConnected||!isPortalViewActive('overview')||!profile?.active)return;
  const labels=Array.from(host.querySelectorAll('[data-child-task]'));
  if(!labels.length)return;
  const selectedScope=roleScope();
  const selectedOwner=selectedScope==='volunteer'?(ownerPid??null):null;
  const actor=profile.user_id;
  const ticket=++childCountEpoch;
  const current=()=>ticket===childCountEpoch&&profile?.active&&profile.user_id===actor&&
    isPortalViewActive('overview')&&roleScope()===selectedScope&&
    (selectedScope!=='volunteer'||ownerPid===selectedOwner)&&
    labels.every(button=>button.isConnected&&host.contains(button));
  const write=(getText)=>{for(const b of labels)b.querySelector('[data-care60-child-count]').textContent=getText(b.dataset.childTask)};
  write(()=>'กำลังโหลด…');
  try{
    const {data,error}=await supabase.rpc('child_report_summary_v243',{p_scope:selectedScope,p_owner_pid:selectedOwner});
    if(error||!Array.isArray(data))throw new Error('Missing child summary');
    const summaries=new Map();
    for(const row of data){
      const {task_type,target,complete,partial,due,late}=row;
      if(!['growth','child_development'].includes(task_type)||summaries.has(task_type)||
        ![target,complete,partial,due,late].every(n=>Number.isSafeInteger(n)&&n>=0)||
        target!==complete+partial+due||late>complete)throw new Error('Invalid child summary');
      summaries.set(task_type,row);
    }
    if(!current())return;
    for(const button of labels){
      // The grouped RPC omits tasks with no eligible children.
      const {target,complete,due,partial,late}=summaries.get(button.dataset.childTask)||
        {target:0,complete:0,due:0,partial:0,late:0};
      const rate=target?100*complete/target:0;
      button.querySelector('[data-care60-child-count]').innerHTML=`
        <span class="child-result">ทำครบ ${num(complete)} จากเป้าหมาย ${num(target)} คน</span>
        <strong>${target?rate.toFixed(1)+'%':'ไม่มีเป้าหมาย'}</strong>
        <span class="child-meter" aria-hidden="true"><i style="width:${rate}%"></i></span>
        <span class="child-pending">คงเหลือ ${num(due+partial)} คน${partial?' · รวมทำบางส่วน '+num(partial)+' คน':''}</span>
        ${late?'<span class="child-result">ครบแล้ว · นอกช่วง '+num(late)+' คน</span>':''}`;
    }
  }catch{
    if(current())write(()=>'ยังโหลดยอดคงเหลือไม่ได้');
  }
}

// Overview tabs. Each tab asks the server for its own numbers when first opened.
// Without the tab bar (older shell, tests) every part counts as open.
const OVERVIEW_TABS=[['today','งานวันนี้'],['people','ประชากร'],['metrics','ตัวชี้วัด'],['usage','การใช้งาน']];
let overviewTab='today',overviewUser=null,overviewLoaders={},overviewOpened=new Set();
const simpleOverview=()=>document.documentElement.dataset.ovTab==='simple';
const tabOpen=name=>{const tab=document.documentElement.dataset.ovTab;return simpleOverview()?Boolean($('.vhv-more')?.open):!tab||tab===name;};
function openOverviewParts(){
  for(const [name,run] of Object.entries(overviewLoaders)){
    if(!tabOpen(name)||overviewOpened.has(name))continue;
    overviewOpened.add(name);run();
  }
}
function selectOverviewTab(name,bar=$('#overview-tabs')){
  overviewTab=name;document.documentElement.dataset.ovTab=name;
  bar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ov===name)));
  openOverviewParts();
}
function mountOverviewTabs(){
  const bar=$('#overview-tabs');if(!bar)return;
  const key=profile.user_id+':'+profile.role;
  if(overviewUser===key)return;
  overviewUser=key;overviewLoaders={};overviewOpened.clear();
  // Volunteers and staff get one page without tabs: work first, the rest behind one button.
  // Staff keep their scope buttons, which move into this bar and drive the whole page.
  if(profile.role!=='admin'){bar.replaceChildren();document.documentElement.dataset.ovTab='simple';return;}
  bar.replaceChildren(...OVERVIEW_TABS.map(([name,label])=>{
    const b=document.createElement('button');b.type='button';b.dataset.ov=name;b.textContent=label;
    b.onclick=()=>selectOverviewTab(name);return b;
  }));
  selectOverviewTab('today',bar);
}

// Two large buttons shared by every role.
function overviewActions(host,map){
  const risk=document.createElement('button');
  risk.type='button';
  // The follow-up module owns this list; its own button stays in the page but is not shown.
  risk.onclick=()=>host.querySelector(':scope>[data-nf-launch]')?.click();
  const actions=document.createElement('div');actions.className='vhv-actions';
  for(const [button,text,icon] of [[map,'แผนที่บ้าน',0],[risk,'ติดตามกลุ่มเสี่ยง',3]]){
    button.innerHTML=`<i class="icon3d" aria-hidden="true" style="background-position-x:${icon/7*100}%"></i><span>${text}</span>`;
    actions.append(button);
  }
  // This list follows the account's rights, not the scope buttons.
  if(profile.role==='staff')risk.insertAdjacentHTML('beforeend','<small>ทุกคนในสิทธิ์ของฉัน</small>');
  return actions;
}
// Admin: today-v227 shows this module's open work inside its own groups and presses the
// original buttons, which stay here hidden. No extra request is made.
function arrangeAdminToday(host,d){
  const root=host.querySelector('.care60'),today=root.querySelector('[data-ov="today"].care60-section');
  root.querySelector('.care60-status-legend').remove();
  root.querySelector('.care60-head').dataset.ov='people metrics';
  const actions=overviewActions(host,today.querySelector('[data-care60-map]'));
  actions.dataset.ov='today';root.prepend(actions);today.hidden=true;
  root.dataset.today=JSON.stringify({due:d.ncd_due,targets:d.ncd_targets,review:d.review_houses,missing:d.missing_coordinates,cases:d.followup_open});
  document.dispatchEvent(new Event('phc:care-overview-rendered'));
}
function simplifyOverview(host,d){
  const root=host.querySelector('.care60'),head=root.querySelector('.care60-head'),people=root.querySelector('.care60-people'),today=root.querySelector('[data-ov="today"].care60-section');
  root.querySelectorAll('.care60-note,.care60-status-legend').forEach(e=>e.remove());
  root.querySelector('.child-progress+small')?.remove();
  root.querySelector('.care60-progress-head small').textContent='ความก้าวหน้าการคัดกรอง NCD';
  const bar=$('#overview-tabs'),scopes=head.querySelector('.care60-scope');
  if(bar&&scopes){
    const focused=bar.contains(document.activeElement);
    scopes.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('active'))));
    scopes.querySelector('[data-care60-scope="community"]').textContent='ชุมชน';
    const pick=head.querySelector('.care60-owner');
    bar.replaceChildren(scopes,...(pick?[pick]:[]));
    if(focused)(pick?.querySelector('select')||scopes.querySelector('.active'))?.focus({preventScroll:true});
  }
  const actions=overviewActions(host,today.querySelector('[data-care60-map]'));
  today.querySelector('[data-care60-health="due"]').remove(); // same count as the NCD work card above
  const homes=today.querySelector('[data-care60-open]'),follow=today.querySelector('[data-care60-followup]');
  if(!(Number(d.missing_coordinates)+Number(d.review_houses)>0))homes.remove();
  // Most of these are 9-domain results to keep an eye on, not tasks. With the results page they open sorted by group.
  const sorted=FLAGS.phase1&&FLAGS.serverReady;
  if(!(Number(d.followup_open)>0))follow.remove();
  else if(sorted){follow.className='prb-watch-bar';follow.textContent='ผลคัดกรองผู้สูงอายุ 9 ด้าน: ปกติ เสี่ยง ส่งต่อ ›';}
  else follow.textContent=`เฝ้าระวังผลคัดกรองที่พบความเสี่ยง ${num(d.followup_open)} เรื่อง ›`;
  today.querySelector('h3').textContent='เรื่องที่ควรดูต่อ';
  const more=document.createElement('details');more.className='vhv-more';
  more.innerHTML=`<summary><span>ดูข้อมูลเพิ่มเติม<small>ผลงานเด็กและการคัดกรอง${profile.role==='staff'?'ในขอบเขตที่เลือก':'ที่ฉันดูแล'}</small></span></summary>`;
  more.append(head.querySelector('p:last-child'),...root.querySelectorAll(':scope>[data-ov="metrics"],:scope>[data-ov="people"]'));
  more.ontoggle=openOverviewParts;
  head.remove();
  root.replaceChildren(people,...(today.querySelector('button')?[today]:[]),actions,more);
}

async function updateDiagnosedCounts(section){
  const selectedScope=roleScope();
  const owner=selectedScope==='volunteer'?(ownerPid??null):null;
  try{
    const {data,error}=await sharedCall(
      `care-diagnosed:${selectedScope}:${owner??''}`,
      ()=>supabase.rpc('care_diagnosed_counts',{p_scope:selectedScope,p_owner_pid:owner}),
      30000
    );
    if(error||!data)throw error||new Error('Missing diagnosis counts');
    for(const key of ['ht_only','dm_only','both']){
      section.querySelector(`[data-diagnosed-count="${key}"]`).textContent=known(data[key]);
    }
    section.querySelector('[data-diagnosed-status]').textContent='นับคนไม่ซ้ำ ตามทะเบียนจาก JHCIS';
  }catch{
    section.querySelector('[data-diagnosed-status]').textContent='โหลดยอดผู้ป่วยไม่ได้';
  }
}

// Who is in care, in three groups, open on the overview for every role. A number the server did not send is a dash, never 0.
const known=v=>v==null||v===''?'—':num(v);
// Position in people-icons-3d.webp: five ages, homebound, bedridden, disabled, blood pressure, sugar, both. Decorative; the words carry the meaning.
const picture=i=>`<i class="care60-pic" style="background-position-x:${i*10}%" aria-hidden="true"></i>`;
function peopleGroups(d){
  const tile=(attr,icon,value,label)=>`<button type="button" ${attr}>${picture(icon)}<strong>${known(value)}</strong><small>${label}</small></button>`;
  return `<section class="care60-section care60-people" data-ov="today people"><h3>${profile.role==='user'?'คนที่ฉันดูแล':'ประชากรในความดูแล'} แยกตามกลุ่ม</h3>
    <p>${profile.role==='admin'?'ทุกชุมชน':esc(currentScopeLabelV20135())} · ${known(d.service_people??d.people)} คน</p>
    <h4>กลุ่มวัย</h4><div class="care60-group five">${[['เด็กปฐมวัย',0,d.early_child,'0–5 ปี'],['เด็กวัยเรียน',1,d.school_age,'วัยเรียน'],['วัยรุ่นและเยาวชน',2,d.youth,'วัยรุ่น'],['วัยทำงาน',3,d.working_age,'ทำงาน'],['ผู้สูงอายุ',4,d.older_people,'สูงอายุ']].map(([k,i,v,l])=>tile(`data-care60-stage="${k}"`,i,v,l)).join('')}</div>
    <h4>กลุ่มพึ่งพิงและพิการ</h4><div class="care60-group">${tile('data-care60-special="homebound"',5,d.homebound_people,'ติดบ้าน')}${tile('data-care60-special="bedridden"',6,d.bedridden_people,'ติดเตียง')}${tile('data-care60-special="disabled"',7,d.disabled_people,'พิการ')}</div>
    <p class="care60-basis">ติดบ้าน ติดเตียง ตามผลประเมิน ADL ล่าสุด${d.adl_assessed_people==null?'':` · ประเมินแล้ว ${num(d.adl_assessed_people)} คน`}</p>
    <div data-care-diagnosed><h4>กลุ่มป่วย</h4><div class="care60-group">${[['ht_only',8,'ความดันสูง อย่างเดียว'],['dm_only',9,'เบาหวาน อย่างเดียว'],['both',10,'เป็นทั้งสองโรค']].map(([k,i,l])=>`<article>${picture(i)}<strong data-diagnosed-count="${k}">—</strong><small>${l}</small></article>`).join('')}</div>
    <p class="care60-basis" role="status" data-diagnosed-status>กำลังโหลดยอดผู้ป่วย…</p></div>
  </section>`;
}
// The sick counts are a request of their own: asked when the box comes near the screen, once for each drawing.
let peopleSeen=null;
function whenPeopleSeen(host){
  peopleSeen?.disconnect();const box=host.querySelector('[data-care-diagnosed]');if(!box)return;
  peopleSeen=new IntersectionObserver(list=>{if(!list.some(x=>x.isIntersecting))return;peopleSeen.disconnect();if(box.isConnected)void updateDiagnosedCounts(box);},{rootMargin:'200px'});
  peopleSeen.observe(box);
}

function render(d){
  const host=$('#stats');if(!host)return;
  host.classList.add('care60-host');
  const target=Number(d.ncd_targets||0),done=Number(d.ncd_done||0),pct=target?Math.round(done*1000/target)/10:0;
  const scopeToggle=profile.role==='staff'?`<div class="care60-scope" role="group" aria-label="ขอบเขตข้อมูล"><button type="button" data-care60-scope="self" class="${scope==='self'?'active':''}">ของฉัน</button><button type="button" data-care60-scope="volunteer" class="${scope==='volunteer'?'active':''}">ราย อสม.</button><button type="button" data-care60-scope="community" class="${scope==='community'?'active':''}">ชุมชนของฉัน</button></div>${scope==='volunteer'?`<label class="care60-owner">เลือก อสม.<select data-care60-owner>${staffVolunteers.map(v=>`<option value="${esc(v.volunteer_pid)}" ${Number(v.volunteer_pid)===Number(ownerPid)?'selected':''}>${esc(v.display_name)}</option>`).join('')}</select></label>`:''}`:'';
  const showAssignment=profile.role==='admin'||(profile.role==='staff'&&roleScope()==='community');
  const assignmentHtml=assignment=>{const assignedPeople=Number(assignment?.assigned_people||0),fallbackPeople=Number(assignment?.fallback_people||0),unresolvedPeople=Number(assignment?.unresolved_people||0),noVolunteer=Number(assignment?.no_volunteer_people||0),inactiveVolunteer=Number(assignment?.inactive_volunteer_people||0),noActiveUser=Number(assignment?.no_active_user_people||0);
  return `<h3>ความครอบคลุมผู้รับผิดชอบ</h3><div class="care60-next"><button type="button" class="map" data-care60-assignment="assigned">✅ มีผู้รับผิดชอบ ${num(assignedPeople)} คน</button><button type="button" class="${fallbackPeople>0?'bad':''}" data-care60-fallback>👥 Staff ดูแลแทน ${num(fallbackPeople)} คน<small>ไม่มี อสม. ${num(noVolunteer)} · อสม.หยุดปฏิบัติงาน ${num(inactiveVolunteer)} · ยังไม่มีบัญชี ${num(noActiveUser)}</small></button><button type="button" class="${unresolvedPeople>0?'bad':''}" data-care60-unresolved>⚠️ ไม่ทราบชุมชน ${num(unresolvedPeople)} คน<small>ส่งให้ Admin ตรวจสอบ ไม่มอบหมายโดยการเดา</small></button></div>`;};
  const h=d.hdc_reference||null;
  const hdcBlock=(profile.role==='admin'&&h)?`<section class="care60-section care60-hdc" data-ov="metrics"><div class="care60-section-head"><h3>เทียบตัวชี้วัด HDC ปี ${esc(h.fiscal_year_be||'')}</h3><small>ภาพรวมหน่วยบริการ ${esc(h.hospcode||'')}</small></div><div class="care60-ref-grid">${metricRefCard('ประเมิน ADL ผู้สูงอายุ',h.elderly_adl)}${metricRefCard('คัดกรองผู้สูงอายุ 9 ด้าน',h.elderly_9_domains)}${metricRefCard('คัดกรองเบาหวาน',h.dm_screen)}${metricRefCard('คัดกรองความดัน',h.ht_screen)}</div><div class="care60-note">แหล่งอ้างอิง: MoPH Open Data ผ่าน hdc-app · เป็นยอดรวมทางการระดับหน่วยบริการ จึงอาจไม่เท่ารายชื่อปฏิบัติงาน JHCIS/J-Report หลังการตัดซ้ำและประมวลผลส่วนกลาง</div></section>`:'';
  host.innerHTML=`<section class="care60">
    <div class="care60-head" data-ov="today people metrics"><div><p class="eyebrow">CARE DASHBOARD</p><h2>ภาพรวมการดูแลประชากร</h2><p>${esc(d.scope_label||'ข้อมูลตามสิทธิ์')} · ${num(d.houses)} หลัง${esc(snapshotLabel(d.snapshot_generated_at))}</p></div>${scopeToggle}</div>
    <section class="care60-section" data-ov="metrics"><h3>ผลงานเด็ก 0–5 ปี · ไตรมาสนี้</h3>
      <div class="child-progress">
        <button type="button" data-child-task="growth">ชั่งน้ำหนัก–วัดส่วนสูง<small data-care60-child-count aria-live="polite">กำลังโหลด…</small>ดูรายชื่อ ›</button>
        <button type="button" data-child-task="child_development">ติดตามพัฒนาการเด็ก<small data-care60-child-count aria-live="polite">กำลังโหลด…</small>ดูรายชื่อ ›</button>
      </div>
      <small>เกณฑ์ภาคสนาม · นับผลครบในไตรมาส รวมพัฒนาการที่ครบ 5 ด้านนอกช่วง แยกจาก KPI/HDC</small>
    </section>
    <section class="care60-section" data-ov="today"><h3>งานที่ยังต้องทำ</h3><div class="care60-next"><button type="button" data-care60-map>เปิดแผนที่บ้าน</button><button type="button" class="map" data-care60-open="houses">📍 ไม่มีพิกัด ${num(d.missing_coordinates)} หลัง · ต้องตรวจ ${num(d.review_houses)} หลัง</button><button type="button" data-care60-health="due">🟡 ยังไม่ได้คัดกรอง NCD ${num(d.ncd_due)} คน<small>จากเป้าหมาย ${num(d.ncd_targets)} คน ปีงบประมาณนี้</small></button><button type="button" class="bad" data-care60-followup>🔴 เคสที่ต้องติดตามหลังคัดกรอง ${num(d.followup_open)} เคส<small>นับเป็นเคส หนึ่งคนมีได้หลายเคส · กดดูรายชื่อ</small></button></div></section>
    <h3 class="care60-ncd-title" data-ov="metrics">คัดกรอง NCD ปีงบประมาณนี้</h3>
    <div class="care60-kpis" data-ov="metrics">
      <article class="care60-kpi tone-info"><button type="button" data-care60-open="houses"><small>ประชากรฐานบริการ</small><strong>${num(d.service_people??d.people)} คน</strong></button></article>
      <article class="care60-kpi tone-info"><button type="button" data-care60-health="targets"><small>เป้าหมายคัดกรอง NCD</small><strong>${num(d.ncd_targets)} คน</strong></button></article>
      <article class="care60-kpi ${Number(d.ncd_done)>0?'tone-success':'tone-neutral'}"><button type="button" data-care60-health="targets"><small>คัดกรอง NCD แล้ว</small><strong>${num(d.ncd_done)} คน</strong></button></article>
      <article class="care60-kpi ${Number(d.ncd_due)>0?'tone-warning':'tone-neutral'}"><button type="button" data-care60-health="due"><small>ยังไม่ได้คัดกรอง NCD</small><strong>${num(d.ncd_due)} คน</strong></button></article>
    </div>
    <div class="care60-progress" data-ov="metrics"><div class="care60-progress-head"><div><small>ความก้าวหน้า NCD ตามบัญชีปฏิบัติงาน J-Report/JHCIS</small><strong>${num(done)} / ${num(target)} คน</strong></div><b>${pct}%</b></div><div class="care60-bar"><i style="width:${Math.min(100,pct)}%"></i></div></div>
    ${profile.role==='admin'?`<div class="care60-note" data-ov="metrics">ยอดนี้นับว่า “คัดกรองแล้วหรือยัง” ส่วนการ์ด “ผล NCD เสี่ยงขึ้นไป” ในแท็บงานวันนี้นับคนที่ตรวจแล้วพบผลระดับเสี่ยงขึ้นไป จึงไม่ใช่ตัวเลขชุดเดียวกัน</div>`:''}
    <div class="care60-note care60-source" data-ov="metrics people">${profile.role==='admin'?'ตัวเลขรายบุคคลใช้ JHCIS/J-Report แบบอ่านอย่างเดียว · ฐานประชากรปฏิบัติงาน = JHCIS Type 1 และ 3 เท่านั้น · สถานะอยู่จริง/คุณภาพข้อมูลติดตามแยกต่างหาก · HDC ใช้เป็นตัวเลขอ้างอิงทางการ':'นับเฉพาะคนที่อยู่จริงในพื้นที่ · ข้อมูลจาก JHCIS'}</div>
    <div class="care60-status-legend" data-ov="today" aria-label="ความหมายของสีสถานะ"><span class="green"><i></i>ปกติ / สำเร็จ</span><span class="yellow"><i></i>ต้องติดตาม</span><span class="orange"><i></i>ควรตรวจ / เร่งดำเนินการ</span><span class="red"><i></i>เร่งด่วน / เสี่ยงสูง</span></div>
    ${peopleGroups(d)}
    ${hdcBlock}
    ${showAssignment?'<section class="care60-section" data-ov="people" data-assignment><h3>ความครอบคลุมผู้รับผิดชอบ</h3><p role="status">กำลังโหลด…</p></section>':''}
    ${profile.role==='admin'?'<section class="care60-section" data-ov="usage" data-daily-presence></section>':''}

  </section>`;
  if(simpleOverview())simplifyOverview(host,d);
  else if(profile.role==='admin'&&$('#prb-today')&&document.documentElement.dataset.ovTab)arrangeAdminToday(host,d);
  document.querySelectorAll('[data-care60-scope]').forEach(b=>b.onclick=async()=>{scope=b.dataset.care60Scope;if(scope==='volunteer'&&!staffVolunteers.length)await loadStaffVolunteers();if(scope==='volunteer'&&!ownerPid){scope='self';}try{localStorage.setItem('phc.care.scope',scope);if(ownerPid)localStorage.setItem('phc.care.volunteer',String(ownerPid));}catch{}broadcastScope();await reloadCareScope();});
  const owner=document.querySelector('[data-care60-owner]');if(owner)owner.onchange=async()=>{ownerPid=Number(owner.value)||null;try{if(ownerPid)localStorage.setItem('phc.care.volunteer',String(ownerPid));}catch{}broadcastScope();await reloadCareScope();};
  host.querySelector('[data-care60-map]')?.addEventListener('click',()=>{
    if(openPanel('communities'))document.dispatchEvent(new Event('phc:open-community-map'));
  });
  host.querySelectorAll('[data-care60-open]').forEach(b=>b.onclick=()=>{const name=b.dataset.care60Open;if(name==='houses'&&!openPanel('houses'))openPanel('communities');});
  for(const b of host.querySelectorAll('[data-child-task]')){
    b.onclick=()=>openChildList(supabase,b.dataset.childTask,roleScope(),ownerPid);
  }
  host.querySelectorAll('[data-care60-health]').forEach(b=>b.onclick=()=>openHealth(b.dataset.care60Health||'all',''));
  host.querySelector('[data-care60-followup]')?.addEventListener('click',e=>e.currentTarget.classList.contains('prb-watch-bar')?import('./prb-today-v294.mjs?v=2.0.306').then(m=>m.openResults('elderly9')).catch(openFollowups):openFollowups());
  const loadAssignment=async()=>{
    const section=host.querySelector('[data-assignment]');if(!section)return;
    const rs=roleScope();let a;
    try{a=await sharedCall(`assignment-summary-v2058:${rs}:`,async()=>{let r=await supabase.rpc('assignment_summary_fast_v2058',{p_scope:rs,p_owner_pid:null});if(r.error)r=await supabase.rpc('assignment_summary_v2033',{p_scope:rs,p_owner_pid:null});return r;},300000);}catch(error){a={error};}
    if(!section.isConnected)return;
    if(a.error||!a.data){section.querySelector('[role=status]').textContent='โหลดยอดผู้รับผิดชอบไม่ได้';return;}
    section.innerHTML=assignmentHtml(a.data);
    section.querySelector('[data-care60-assignment]').onclick=()=>openHealth('field_targets','','assigned');
    section.querySelector('[data-care60-fallback]').onclick=()=>openHealth('field_targets','','fallback');
    section.querySelector('[data-care60-unresolved]').onclick=()=>{if(profile.role==='admin')openHealth('field_targets','','unresolved');};
  };
  host.querySelectorAll('[data-care60-stage]').forEach(b=>b.onclick=()=>openHealth('field_targets',b.dataset.care60Stage));
  host.querySelectorAll('[data-care60-special]').forEach(b=>b.onclick=()=>openSpecialPeopleV20135(b.dataset.care60Special));
  overviewOpened.clear();
  overviewLoaders={
    people:()=>{void loadAssignment();},
    metrics:()=>{void refreshChildCounts(host);}
  };
  if(profile.role==='admin')overviewLoaders.usage=()=>mountVisits(host.querySelector('[data-daily-presence]'),supabase);
  openOverviewParts();
  whenPeopleSeen(host);
}
function reloadCareScope(){
  if(simpleOverview()){
    $('#stats .care60')?.classList.add('stale');
    document.querySelectorAll('#overview-tabs [data-care60-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.care60Scope===scope)));
  }
  // A slow reply for the prior scope must not leave its counts visible or
  // prevent a fresh dashboard request for the newly selected scope.
  childCountEpoch+=1;
  for(const label of document.querySelectorAll('#stats [data-care60-child-count]'))label.textContent='กำลังโหลด…';
  if(loading){loadEpochV2040+=1;loading=false;}
  return load();
}
function ownsCareLoadV2040(epoch){return epoch===loadEpochV2040&&isPortalViewActive('overview');}
async function load(){if(loading||!profile?.active||!isPortalViewActive('overview'))return;const epoch=++loadEpochV2040;loading=true;try{const rs=roleScope(),op=rs==='volunteer'?(ownerPid??null):null;let {data,error}=await sharedCall(`report-snapshot:care-v2195:${rs}:${op??''}:${careRefreshSerialV2216}`,()=>supabase.rpc('report_snapshot_care_v2195',{p_scope:rs,p_owner_pid:op}),180000);if(!ownsCareLoadV2040(epoch))return;if((error||!data)&&roleScope()!=='volunteer'){const legacy=await supabase.rpc('report_snapshot_v2031',{p_report_key:'care',p_scope:roleScope()});data=legacy.data;error=legacy.error;if(!ownsCareLoadV2040(epoch))return;}if((error||!data)&&roleScope()!=='volunteer'){const live=await supabase.rpc('care_dashboard_v1861',{p_scope:roleScope()});data=live.data;error=live.error;if(!ownsCareLoadV2040(epoch))return;}if(error)throw error;data=data||{};if(data.followup_open==null){const f=await supabase.rpc('screening_followup_count_v2195',{p_scope:rs,p_owner_pid:op});if(!f.error)data={...data,followup_open:Number(f.data||0)}}if(ownsCareLoadV2040(epoch))render(data);}catch(e){const host=$('#stats');if(ownsCareLoadV2040(epoch)&&host)host.innerHTML=`<article class="stat"><small>Dashboard</small><strong>โหลดไม่สำเร็จ</strong><span>${esc(e.message)}</span></article>`;}finally{if(epoch===loadEpochV2040)loading=false;}}
async function enhance(){profile=await loadProfile();if(!profile?.active)return;mountOverviewTabs();if(profile.role==='staff'){try{const saved=localStorage.getItem('phc.care.scope')||localStorage.getItem('phc.field.scope');scope=['self','volunteer','community'].includes(saved)?saved:'self';ownerPid=Number(localStorage.getItem('phc.care.volunteer'))||null;}catch{scope='self';}try{await loadStaffVolunteers();}catch{if(scope==='volunteer')scope='self';}}else scope=profile.role==='admin'?'all':'self';broadcastScope();await load();}
async function syncSharedScope(event){if(profile?.role!=='staff'||event.detail?.source==='care-dashboard')return;const next=['self','volunteer','community'].includes(event.detail?.scope)?event.detail.scope:'self';const nextOwner=Number(event.detail?.volunteer_pid)||ownerPid;if(scope===next&&ownerPid===nextOwner)return;scope=next;ownerPid=nextOwner;try{localStorage.setItem('phc.care.scope',scope);localStorage.setItem('phc.field.scope',scope);if(ownerPid)localStorage.setItem('phc.care.volunteer',String(ownerPid));}catch{}const overview=$('[data-portal-panel="overview"]');if(overview&&!overview.hidden)await reloadCareScope();}
function start(){setVersion();bindPortalActivation('health',()=>{const host=document.querySelector('[data-portal-panel="health"]');if(!host||host.querySelector('[data-followup-menus]'))return;const nav=document.createElement('nav');nav.dataset.followupMenus='';for(const [tab,label] of [['elderly9','แจ้งเตือนผู้สูงอายุ 9 ด้าน']]){const b=document.createElement('button');b.className='care60-btn';b.textContent=label;b.onclick=async()=>{profile=await loadProfile();if(!profile?.active)return;openFollowupCenter(supabase,{scope:roleScope(),ownerPid:roleScope()==='volunteer'?ownerPid:null},tab);};nav.append(b);}host.prepend(nav);});bindPortalActivation('overview',enhance);document.addEventListener('phc:portal-view-changed',e=>{if(e.detail?.view!=='overview'){loadEpochV2040+=1;childCountEpoch+=1;loading=false;}});document.addEventListener('phc:child-work-saved',()=>{if(tabOpen('metrics'))void refreshChildCounts();else overviewOpened.delete('metrics');});document.addEventListener('phc:care-scope-changed',event=>{syncSharedScope(event).catch(()=>{})});document.addEventListener('phc:report-snapshot-refreshed',()=>{careRefreshSerialV2216+=1;invalidateShared('report-snapshot:care');if(isPortalViewActive('overview')){if(loading){loadEpochV2040+=1;loading=false;}load().catch(()=>{});}});}
export async function initCareDashboard1860(url,key){if(window.__PHC_CARE_DASHBOARD_1860__)return;window.__PHC_CARE_DASHBOARD_1860__=true;injectStyle();supabase=await getSharedSupabase(url,key);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();}