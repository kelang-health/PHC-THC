import {getSharedSupabase,getSharedProfile} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=2.0.261';
const client=await getSharedSupabase(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const anchor=document.getElementById('admin-ops-entry');
let seq=0;
async function sync(){
 const serial=++seq; anchor.hidden=true;
 try{
  const p=await getSharedProfile(client);
  if(serial===seq)anchor.hidden=!(p?.role==='admin'&&p.active===true&&!p.must_change_password);
 }catch{}
}
if(anchor){
 anchor.addEventListener('click',()=>{
   try{const back=new URL('./index.html',location.href);const current=new URL(location.href);const view=current.searchParams.get('view');if(view&&/^[a-z0-9_-]{1,40}$/i.test(view))back.searchParams.set('view',view);sessionStorage.setItem('phc-ops-return',back.href);}catch{}
 });
 client.auth.onAuthStateChange((e)=>{if(e==='SIGNED_OUT'){++seq;anchor.hidden=true;}else setTimeout(sync,0);});
 void sync();
}
