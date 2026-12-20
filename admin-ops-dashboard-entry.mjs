import {mountAdminDashboard} from './admin-ops-dashboard.mjs';
import {getSharedSupabase} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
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
let back=null;
try{back=sessionStorage.getItem('phc-ops-return');}catch{}
const api={
 summary:async({community})=>{
  const r=await rpc('admin_ops_summary_v234',{p_community:community});
  return {...r,drilldowns:[...Object.keys(kinds),'work.due','work.partial']};
 },
 detail:async({kind,community,offset,limit})=>{
  if(Object.hasOwn(kinds,kind)){
    const r=await rpc('admin_ops_houses_v234',{p_community:community,p_kind:kinds[kind],p_offset:offset,p_limit:limit});
    return {items:r.items.map(x=>({...x,status:labels[x.status]??'ไม่ทราบ'})),hasMore:r.hasMore};
  }
  if(!['work.due','work.partial'].includes(kind)||limit!==30||offset%30!==0) throw denied(400);
  const r=await rpc('admin_pending_field_report_v230',{p_filter:kind.split('.')[1],p_task:'',p_community:community,p_search:'',p_page:offset/30});
  const items=r.rows.map(x=>({label:`${x.name??''} · บ้าน ${x.house??'ไม่ระบุ'}${x.moo?' หมู่ '+x.moo:''}`,community:x.community,owner:x.volunteer??labels[x.assignment==='unassigned'?'unlinked':'check_registry'],status:(x.tasks??[]).map(t=>t.label+' '+(labels[t.status]??'')).join(' / ')}));
  return {items,hasMore:offset+items.length<r.total};
 }
};
let revoked=false;
function hide(){revoked=true;const d=document.querySelector('dialog');if(d?.open)d.close();document.getElementById('dashboard')?.replaceChildren();document.getElementById('dashboard')?.setAttribute('hidden','');const n=document.getElementById('notice');if(n)n.textContent='เซสชันสิ้นสุดแล้ว กรุณากลับไปเข้าเว็บแอปใหม่';}
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')hide();});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
if(!revoked)await mountAdminDashboard(api,{returnURL:back});
