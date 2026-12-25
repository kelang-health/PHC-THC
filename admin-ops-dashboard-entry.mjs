import {mountAdminDashboard} from './admin-ops-dashboard.mjs?v=240';
import {getSharedSupabase} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {waitingRows} from './member-waiting-v2261.mjs?v=2.0.282';
import {SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY} from './admin-ops-config-v234.mjs';
const client = await getSharedSupabase(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const denied=(status)=>Object.assign(new Error('Dashboard unavailable'),{status});
const labels={linked:'ผูก อสม. แล้ว',unlinked:'ยังไม่ผูก อสม.',check_registry:'ตรวจทะเบียน อสม.',due:'ยังไม่เริ่ม',partial:'ทำบางส่วน'};
const kinds={'houses.total':'all','houses.linked':'linked','houses.unlinked':'unlinked','houses.check_registry':'check_registry'};
async function rpc(name,args){
 const {data,error,status}=await client.rpc(name,args);
 if(error) throw denied(error.code==='42501'?403:status);
 return data;
}
const roles={admin:'ผู้ดูแล',staff:'เจ้าหน้าที่',user:'อสม.'};
let waiting=null;
let back=null;
try{back=sessionStorage.getItem('phc-ops-return');}catch{}
const formatAt=v=>v&&!Number.isNaN(Date.parse(v))?new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date(v)):'ไม่ทราบ';
const bkkDay=(t)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
function dates({days,start,end}){
 const now=new Date(), today=bkkDay(now), allowed=bkkDay(new Date(now.getTime()-92*864e5));
 if(days==='custom'){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(start??'')||!/^\d{4}-\d{2}-\d{2}$/.test(end??'')||start<allowed||end>today||start>end)throw denied(400);
   return {p_start:start,p_end:end};
 }
 if(![1,7,30].includes(days))throw denied(400);
 return {p_start:bkkDay(new Date(now.getTime()-(days-1)*864e5)),p_end:today};
}
const api={
 summary:async(filter)=>{
  const {community}=filter;
  const args=Object.freeze(dates(filter));
  const r=await rpc('admin_ops_summary_v234',{p_community:community});
  // Either may fail on its own; the rest of the page still shows.
  const optional=p=>p.catch(e=>{if(e.status===401||e.status===403)throw e;return null;});
  const [usage,attention,extra]=await Promise.all([optional(rpc('admin_ops_usage_v236',{...args,p_community:community})),optional(rpc('admin_ops_attention_v238',{p_community:community})),optional(rpc('admin_ops_extra_v239',{p_community:community}))]);
  return {...r,dateAvailable:true,activityRange:args,usage,attention,extra,login:{...r.login,active:usage?.active??null,success:usage?.success??null,workers:usage?.workers??null,failed:null},work:{...r.work,tasks:usage?.tasks??null},drilldowns:[...Object.keys(kinds),'work.due','work.partial','work.pending',...(attention?['requests.waiting','accounts.idle']:[]),...(extra?['houses.no_gps']:[]),...(usage?['login.active','login.success','login.workers']:[])]};
 },
 detail:async(filter)=>{
  const {kind,community,offset,limit,activityRange}=filter;
  if(kind.startsWith('login.')&&!activityRange)throw denied(400);
  if(kind==='login.active'||kind==='login.success'){
    const r=await rpc('admin_ops_login_accounts_v235',{...activityRange,p_community:community,p_offset:offset,p_limit:limit});
    return {hasMore:r.hasMore,items:r.items.map(x=>({label:x.label,community:x.community,status:`เข้าระบบ ${x.sessions} ครั้ง · ล่าสุด ${formatAt(x.lastSeen)}`}))};
  }
  if(kind==='login.workers'){
    const r=await rpc('admin_ops_work_accounts_v236',{...activityRange,p_community:community,p_offset:offset,p_limit:limit});
    return {hasMore:r.hasMore,items:r.items.map(x=>({label:x.label,community:x.community,status:`บันทึก ${x.events} รายการ · ล่าสุด ${formatAt(x.lastWorkAt)}`}))};
  }
  if(kind==='houses.no_gps'){
    const r=await rpc('admin_ops_houses_no_gps_v239',{p_community:community,p_offset:offset,p_limit:limit});
    return {hasMore:r.hasMore,items:r.items.map(x=>({label:'บ้าน '+x.label,community:x.community,owner:x.owner??labels[x.status]}))};
  }
  if(kind==='accounts.idle'){
    const r=await rpc('admin_ops_review_accounts_v238',{p_community:community,p_offset:offset,p_limit:limit});
    return {hasMore:r.hasMore,items:r.items.map(x=>({label:x.label,community:x.community,owner:roles[x.role]??x.role,status:x.lastSeen?'ใช้งานล่าสุด '+formatAt(x.lastSeen):'ไม่เคยเข้าระบบ'}))};
  }
  if(kind==='requests.waiting'){
    if(offset===0||!waiting)waiting=waitingRows(await rpc('admin_waiting_member_requests_v2262',{}));
    const rows=waiting.filter(x=>!community||x.community===filter.communityLabel);
    return {hasMore:offset+limit<rows.length,items:rows.slice(offset,offset+limit).map(x=>({label:[x.name,x.house].filter(Boolean).join(' · '),community:x.community,owner:'ผู้แจ้ง '+x.requester,status:x.reason.label+(x.days==null?'':' · ส่งมาแล้ว '+x.days+' วัน')}))};
  }
  if(Object.hasOwn(kinds,kind)){
    const r=await rpc('admin_ops_houses_v234',{p_community:community,p_kind:kinds[kind],p_offset:offset,p_limit:limit});
    return {items:r.items.map(x=>({...x,status:labels[x.status]??'ไม่ทราบ'})),hasMore:r.hasMore};
  }
  const pendingFilters={'work.pending':'','work.due':'due','work.partial':'partial'};
  if(!Object.hasOwn(pendingFilters,kind)||limit!==30||offset%30!==0) throw denied(400);
  const r=await rpc('admin_pending_field_report_v230',{p_filter:pendingFilters[kind],p_task:'',p_community:community,p_search:'',p_page:offset/30});
  const items=r.rows.map(x=>({label:`${x.name??''} · บ้าน ${x.house??'ไม่ระบุ'}${x.moo?' หมู่ '+x.moo:''}`,community:x.community,owner:x.volunteer??labels[x.assignment==='unassigned'?'unlinked':'check_registry'],status:(x.tasks??[]).map(t=>t.label+' '+(labels[t.status]??'')).join(' / ')}));
  return {items,hasMore:offset+items.length<r.total,peopleTotal:r.total,taskTotal:r.task_total,readAt:r.read_at};
 }
};
let revoked=false;
function hide(){revoked=true;const d=document.querySelector('dialog');if(d?.open)d.close();document.getElementById('dashboard')?.replaceChildren();document.getElementById('dashboard')?.setAttribute('hidden','');const n=document.getElementById('notice');if(n)n.textContent='เซสชันสิ้นสุดแล้ว กรุณากลับไปเข้าเว็บแอปใหม่';}
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')hide();});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
if(!revoked)await mountAdminDashboard(api,{returnURL:back});

