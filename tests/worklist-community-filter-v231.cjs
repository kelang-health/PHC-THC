const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const source=fs.readFileSync('field-work-reporting-v200.mjs','utf8');
const listing=source.slice(source.indexOf('async function openWorkList('),source.indexOf('\nasync function openFollowups'));
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage();
await page.setContent('<body><main id="fixture"></main></body>');
await page.addScriptTag({content:`
const openModal=()=>document.querySelector('#fixture'),PAGE_SIZE=50,prepareMobileTableCards=()=>{};
const effectiveScope=()=>scope,ownerPid=77,num=String,esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const statusText=String,priorityText=String,fmtDate=String;
let scope='volunteer',rpcCalls=[];
const lastDashboard={communities:[{community:'ชุมชน ก'},{community:'ชุมชน ข'},{community:'ชุมชน ก'},{community:'ยังไม่ระบุชุมชน'}]};
const supabase={rpc:async(name,args)=>{rpcCalls.push({name,args});return {data:Array.from({length:args.p_offset?1:50},()=>({display_name:'Synthetic',task_type:args.p_task_type,status:args.p_status,community:args.p_community})),error:null}}};
${listing}
window.startFixture=()=>openWorkList({community:'ชุมชน ก',task_type:'growth',status:'due',assignment:'fallback'});
`});
await page.evaluate(()=>startFixture());
const community=page.locator('[data-filter-community]');
assert.equal(await community.locator('option').count(),3);
assert.equal(await community.inputValue(),'ชุมชน ก');
await page.locator('[data-field-more]').click();
await community.selectOption('ชุมชน ข');
await page.locator('[data-filter-status]').selectOption('partial');
await community.selectOption('');
const calls=await page.evaluate(()=>rpcCalls.map(x=>x.args));
assert.deepEqual(calls.map(x=>[x.p_community,x.p_offset,x.p_status]),[['ชุมชน ก',0,'due'],['ชุมชน ก',50,'due'],['ชุมชน ข',0,'due'],['ชุมชน ข',0,'partial'],['',0,'partial']]);
assert(calls.every(x=>x.p_scope==='volunteer'&&x.p_owner_pid===77&&x.p_assignment==='fallback'&&x.p_task_type==='growth'));
console.log('PASS worklist: scoped choices, preset, combined filters, page reset, pagination, unchanged scope and assignment');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
