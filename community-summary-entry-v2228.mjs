// Independent entry point also works while an older field-report module is cached.
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js?v=2.0.261';
import {getSharedSupabase,getSharedProfile,bindPortalActivation,isPortalViewActive} from './shared-runtime-v2035.mjs?v=2.0.126-log-usage';
import {mountAdminCommunitySummary} from './admin-community-summary-v2228.mjs?v=2.0.238';
const client=await getSharedSupabase(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const host=document.querySelector('[data-field200-host]');
let checking=false;
async function ensureSummary(){
 if(checking||!host||!isPortalViewActive('work')||!host.querySelector('.field200')||host.querySelector('.community-summary'))return;
 checking=true;
 try{
  const profile=await getSharedProfile(client);
  if(isPortalViewActive('work')&&host.querySelector('.field200')&&!host.querySelector('.community-summary'))mountAdminCommunitySummary(host,client,profile,{});
 }finally{checking=false;}
}
if(host){new MutationObserver(()=>ensureSummary().catch(()=>{})).observe(host,{childList:true,subtree:true});bindPortalActivation('work',ensureSummary);}
import {install} from './admin-followup-v225.mjs?v=2.0.261';
if(host)install(host,client);
