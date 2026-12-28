// Work due today. With the proposed database part, the count and its list come from one server rule.
// Without it, only the existing functions are used and what they cannot answer stays "not available".
import {FLAGS,keyFor,rpc,sharedCall,scopeOf,today,num} from './prb-core-v294.mjs?v=2.0.305';
export const PAGE=30;
const TTL=60000,DOMAINS={vision:'การมองเห็น',urinary:'การกลั้นปัสสาวะ',hearing:'การได้ยิน',adl:'กิจวัตรประจำวัน',cognition:'ความจำ',depression:'อารมณ์เศร้า',mobility:'การเคลื่อนไหว/หกล้ม',oral:'สุขภาพช่องปาก',nutrition:'โภชนาการ'};
export const domainText=c=>DOMAINS[c]||c||'';
const ask=(p,at,name,args,ttl=TTL)=>sharedCall(keyFor(p,at,name+':'+JSON.stringify(args)),()=>rpc(name,args),ttl);
const scopeArgs=at=>({p_scope:at.scope,p_owner_pid:at.pid});
const legacy=async(key,make,ttl)=>{const r=await sharedCall(key,make,ttl);if(r?.error)throw r.error;return r?.data??r;};
const raw=async(name,args)=>{const {client}=await import('./prb-core-v294.mjs?v=2.0.305');return (await client()).rpc(name,args);};
export const fieldSummary=(p,at)=>legacy(`report-snapshot:field:${at.scope}:${at.pid??''}`,()=>raw('report_snapshot_v2033',{p_report_key:'field',p_scope:at.scope,p_owner_pid:at.pid}),60000);
const careSummary=(p,at)=>legacy(`report-snapshot:care-v2195:${at.scope}:${at.pid??''}:0`,()=>raw('report_snapshot_care_v2195',{p_scope:at.scope,p_owner_pid:at.pid}),180000);
export const myHouses=p=>legacy(`my-household-cards-v2039:${p.user_id}:${p.volunteer_pid}`,()=>raw('my_household_cards_v1860'),60000);
export const noPoint=h=>h.latitude==null||h.longitude==null;

const person=r=>({source_pcucode:r.source_pcucode,source_pid:r.source_pid,display_name:r.display_name,house_id:r.house_id||null,house_no:r.house_no,community:r.community,volunteer_pid:r.volunteer_pid??null,owner_known:'volunteer_pid' in r});
// A 9-domain result that the system did not mark red is something to watch, not a task: volunteers never close it.
export const isWatch=r=>(r.buckets||[]).includes('watch');
const nine=r=>r.followup_type==='elderly9',fromFollowup=r=>({key:'followup:'+r.id,kind:'followup',task_type:r.followup_type,label:(nine(r)?(r.priority==='red'?'ส่งต่อเจ้าหน้าที่ · ':'เฝ้าระวัง · '):'ติดตามผล')+(r.domain_code?domainText(r.domain_code):'คัดกรอง'),reason:r.summary||'พบผลที่ต้องติดตาม',priority:r.priority,due_on:null,since:String(r.created_at||'').slice(0,10),...person(r),buckets:r.priority==='red'?['urgent']:nine(r)?['watch']:[]});
const fromRepeat=r=>({key:'repeat:'+r.source_screen_id,kind:'repeat',task_type:r.kind,label:r.kind==='bp'?'วัดความดันซ้ำ':'เจาะน้ำตาลซ้ำ',
 reason:r.kind==='bp'?`ครั้งก่อน ${r.sbp??'–'}/${r.dbp??'–'} มม.ปรอท`:`ครั้งก่อน ${r.glucose_mg_dl??'–'} มก./ดล.${r.glucose_type==='fasting'?' (งดอาหาร)':r.glucose_type==='random'?' (ไม่งดอาหาร)':''}`,priority:null,due_on:r.due_on,since:r.screened_on,...person(r),buckets:r.due_on===today()?['today']:[]});
// The follow-up list is sorted with the urgent rows first, so reading stops at the first row that is not urgent.
async function urgentRows(p,at){
 const rows=[];for(let offset=0;offset<1000;offset+=50){const page=await ask(p,at,'screening_followup_worklist_v2195',{...scopeArgs(at),p_limit:50,p_offset:offset})||[];rows.push(...page.filter(r=>r.priority==='red'));if(page.length<50||page.some(r=>r.priority!=='red'))return rows.map(fromFollowup);}
 return rows.map(fromFollowup);
}
// Sorted by due date, today first. This older list always covers everything the account may see.
async function repeatRows(p,at,{all=false}={}){
 const rows=[];let total=0;
 for(let offset=0;offset<1000;offset+=50){const d=await ask(p,{scope:'account',pid:null},'ncd_field_worklist_page_v2196',{p_kind:'all',p_search:'',p_offset:offset});const items=d?.items||[];total=Number(d?.total)||0;rows.push(...items);if(items.length<50||(!all&&items.at(-1).due_on>today()))break;}
 return {rows:rows.map(fromRepeat),total};
}
export const repeatIsWholeCommunity=(p,at)=>p.role==='staff'&&at.scope!=='community'&&!FLAGS.serverReady;

const count=rows=>({tasks:rows.length,people:new Set(rows.map(r=>r.source_pcucode+':'+r.source_pid)).size,houses:new Set(rows.map(r=>r.house_id||r.community+'|'+r.house_no)).size});
export async function loadToday(p){
 const at=scopeOf(p);
 if(FLAGS.serverReady)return {...await ask(p,at,'prb_today_v294',scopeArgs(at)),at,source:'server'};
 const [urgent,repeat,field,places]=await Promise.allSettled([urgentRows(p,at),repeatRows(p,at),fieldSummary(p,at),
  at.scope==='self'?myHouses(p).then(h=>({missing:h.filter(noPoint).length,review:h.filter(x=>!noPoint(x)&&x.review_required).length})):careSummary(p,at).then(c=>({missing:c?.missing_coordinates,review:c?.review_houses,dated:c?.snapshot_generated_at}))]);
 if([urgent,repeat,field,places].every(x=>x.status==='rejected'))throw field.reason;
 const f=field.value,left=(f?.tasks||[]).reduce((n,t)=>n+Number(t.due||0)+Number(t.partial||0),0);
 return {at,source:'existing',as_of:f?.as_of||f?.snapshot_generated_at||null,day:today(),
  buckets:{urgent:urgent.value?count(urgent.value):null,overdue:null,today:repeat.value?count(repeat.value.rows.filter(r=>r.buckets.includes('today'))):null,unscreened:f?.tasks?{tasks:left}:null},
  coord_missing:places.value?.missing??null,coord_review:places.value?.review??null,target:f?.target_tasks??null,done:f?.complete_tasks??null,byType:f?.tasks||null,failed:[urgent,repeat,field,places].some(x=>x.status==='rejected')};
}
// The list behind a number, by the same rule as the number.
export async function loadBucket(p,at,bucket,offset=0){
 if(FLAGS.serverReady){const d=await ask(p,at,'prb_today_list_v294',{...scopeArgs(at),p_bucket:bucket,p_limit:PAGE,p_offset:offset});return {rows:d.rows||[],total:Number(d.total)||0,as_of:d.as_of};}
 let rows=[];
 if(bucket==='urgent')rows=await urgentRows(p,at);
 else if(bucket==='today')rows=(await repeatRows(p,at)).rows.filter(r=>r.buckets.includes('today'));
 else if(bucket==='repeat')rows=(await repeatRows(p,at,{all:true})).rows;
 else if(bucket==='follow'||bucket==='all'){
  const f=[];for(let o=0;o<1000;o+=50){const page=await ask(p,at,'screening_followup_worklist_v2195',{...scopeArgs(at),p_limit:50,p_offset:o})||[];f.push(...page.map(fromFollowup));if(page.length<50||f.length>=offset+PAGE*2)break;}
  const r=(await repeatRows(p,at,{all:true})).rows,rank=x=>x.buckets.includes('urgent')?0:x.buckets.includes('today')?2:x.due_on?3:4;
  rows=[...f.filter(x=>!isWatch(x)),...r].sort((a,b)=>rank(a)-rank(b)||String(a.due_on||'9').localeCompare(String(b.due_on||'9')));
 }
 return {rows:rows.slice(offset,offset+PAGE),total:rows.length,counts:count(rows)};
}
export const loadHouseTasks=(p,house,fresh)=>FLAGS.serverReady?fresh?rpc('prb_house_tasks_v294',{p_house_id:house}):ask(p,{scope:'house',pid:house},'prb_house_tasks_v294',{p_house_id:house},15000):Promise.resolve(null);
export const countText=c=>`${num(c.tasks)} งาน · ${num(c.people)} คน · ${num(c.houses)} หลัง${c.tasks>c.people?' (บางคนมีหลายงาน นับคนครั้งเดียว)':''}`;
export {count as countRows};
