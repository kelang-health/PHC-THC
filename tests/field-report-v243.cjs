const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const src=fs.readFileSync('field-work-reporting-v200.mjs','utf8').replace(/^import .*$/gm,'').replace('export async','async');
async function run(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const width of [390,1440]){
 const p=await browser.newPage({viewport:{width,height:900}});
 p.setDefaultTimeout(3000);
 p.on('pageerror',e=>console.error(e.message));
 await p.setContent('<div data-portal-panel="work"><div data-field200-host></div></div>');
 await p.addScriptTag({content:src+`
 const mountAdminCommunitySummary=()=>{},sharedCall=(k,f)=>f(),isPortalViewActive=()=>true;
 const getSharedProfile=()=>({role:'user',active:true}),bindPortalActivation=(k,f)=>window.enter=f;
 const getSharedSupabase=()=>({rpc:async(name,a)=>{
   if(name==='report_snapshot_v2033')return {data:{tasks:[],communities:[{community:'A'}]}};
   if(window.fail)return {error:{message:'offline'}};
   if(name==='child_report_summary_v243')return {data:[{task_type:'child_development',target:52,complete:1,late:1,due:50,partial:1}]};
   if(name!=='field_work_list_v243')throw Error(name);
   window.args=a;
   return {data:Array.from({length:52},(_,i)=>({display_name:'fixture'+i,status:i===0?'complete_late':i===1?'partial':'due',task_type:a.p_task_type}))
     .filter((r,i)=>!a.p_community||i<3)
     .filter(r=>!a.p_status||(a.p_status==='complete'?r.status==='complete_late':r.status!=='complete_late'))
     .slice(a.p_offset,a.p_offset+a.p_limit)};
 }});
 `});
 await p.evaluate(async()=>{await initFieldWorkReportingV200();await window.enter()});
 const btn=p.locator('[data-task=child_development]');
 assert.match(await btn.locator('xpath=ancestor::tr').innerText(),/ค้างรวม 51/);
 await btn.click();
 const rows=p.locator('[data-field-list-body] tr');
 assert.equal(await rows.count(),50);
 await p.click('[data-field-more]');
 assert.equal(await rows.count(),52);
 await p.selectOption('[data-filter-status]','complete');
 assert.equal(await rows.count(),1);
 assert.equal(await rows.locator('.complete_late').innerText(),'ครบแล้ว · นอกช่วง');
 assert.equal(await rows.locator('.complete_late').evaluate(e=>getComputedStyle(e).color),'rgb(22, 97, 61)');
 await p.selectOption('[data-filter-status]','pending');
 await p.click('[data-field-more]');
 assert.equal(await rows.count(),51);
 await p.selectOption('[data-filter-community]','A');
 assert.equal(await rows.count(),2);
 assert.equal(await p.evaluate(()=>args.p_offset),0);
 await p.evaluate(()=>window.fail=true);
 await p.selectOption('[data-filter-task]','growth');
 assert.match(await p.locator('[data-field-count]').innerText(),/ไม่สำเร็จ/);
 await p.evaluate(()=>window.enter());
 assert.equal(await p.locator('[role=alert]').count(),2);
 console.log('PASS work panel',width);
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
