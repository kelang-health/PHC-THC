const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const role of ['user','admin']){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(4500);
 const failures=[];
 page.on('pageerror',e=>failures.push(e.message));
 await page.route('**/*',r=>{
 const file=new URL(r.request().url()).pathname.slice(1);
 if(!file)return r.fulfill({contentType:'text/html',body:'<html lang="th"><section id="portal"><div class="welcome">ยินดีต้อนรับ</div><nav class="portal-nav"></nav><div id="prb-today" data-portal-panel="overview"></div><div id="stats" class="stats care60-host" data-portal-panel="overview"><section style="height:1400px">สรุปพื้นที่</section></div><section data-portal-panel="work" hidden><details class="prb-follow"></details></section></section></html>'});
 const body=file==='config.js'?'export const SUPABASE_URL="https://fixture.test",SUPABASE_PUBLISHABLE_KEY="test"':file.startsWith('shared-runtime')?
 `export const getSharedProfile=async()=>({role:'${role}',active:true,user_id:window.uid}),getSharedSupabase=()=>window.client,isPortalViewActive=()=>true,bindPortalActivation=(v,f)=>f(),sharedCall=(k,f)=>f(),invalidateShared=()=>{};`:fs.readFileSync(file,'utf8');
 return r.fulfill({contentType:file.endsWith('css')?'text/css':'text/javascript',body});
 });
 await page.goto('https://fixture.test/');
 await page.addStyleTag({path:'style.css'});await page.addStyleTag({path:'today-v227.css'});
 await page.evaluate(async()=>{
 window.uid='u1';window.writes=0;window.client={auth:{onAuthStateChange:f=>window.logout=f,getSession:async()=>({data:{session:{user:{id:uid}}}})},rpc:async(name,p)=>{
 if(name==='admin_usage_v227')return {data:{latest:{observed:'2026-12-13',cycle_start:'2026-12-04',cycle_end:'2027-01-04',egress:4.2,cached:0.3,db_gb:0.2}}};
 if(name==='admin_today_v227')return {data:{stats:{ncd:30},pending_houses:2,pending_members:1}};
 if(name==='report_snapshot_v2033')return {data:{tasks:[{task_label:'คัดกรอง NCD',task_type:'ncd',due:12,partial:1}]}};
 if(name==='save_health_ncd_screening_v6'){window.writes++;return window.quota?{status:402,error:{}}:{data:{ok:true}}}
 throw Error(name)
 }};
 document.querySelector('.prb-follow').addEventListener('prb-filter',ev=>window.clicked=ev.detail);
 window.queue=await import('./field-queue-v227.mjs?v=2.0.227');
 await import('./today-v227.mjs');
 });
 await page.waitForSelector('.tiles button');
 if(role==='admin'){
 await page.waitForSelector('.usage .warn');
 await page.locator('.tiles button').filter({hasText:'NCD'}).click();
 assert.equal(await page.evaluate(()=>window.clicked),'ncd');
 await page.click('.usage summary');
 }else{
 assert.equal(await page.locator('.usage').count(),0);
 assert.match(await page.innerText('.tiles'),/13 งาน/);
 }
 for(const width of [360,390,900,901,1024,1366,1920]){
 await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert(await page.evaluate(()=>document.querySelector('#stats').getBoundingClientRect().top>=document.querySelector('#prb-today').getBoundingClientRect().bottom),'overlap at '+width);
 }
 if(role==='admin'){
  await page.locator('.usage summary').click();
  await page.locator('.usage summary').click();
  assert(await page.locator('.usage').evaluate(e=>e.open));
 }
 await page.context().setOffline(true);
 const enqueue=()=>page.evaluate(()=>queue.saveField(client,'save_health_ncd_screening_v6',{p_source_pcucode:'TEST',p_source_pid:5,p_request_id:'demo'},'u1'));
 assert((await enqueue()).error.queued);assert((await enqueue()).error.queued);
 await page.waitForSelector('.pending summary:has-text("1 รายการ")');
 assert.equal(await page.evaluate(()=>writes),0);
 await page.context().setOffline(false);
 await page.click('.pending summary');
 page.on('dialog',d=>d.accept());
 await page.click('.pending button');
 await page.waitForSelector('.pending summary:has-text("0 รายการ")');
 assert.equal(await page.evaluate(()=>writes),1);
 await page.evaluate(()=>window.quota=true);assert((await enqueue()).error.message.includes('402'));
 await page.waitForSelector('.pending summary:has-text("1 รายการ")');
 await page.click('.pending button');
 assert.equal(await page.evaluate(()=>writes),2);
 await page.evaluate(()=>logout('SIGNED_OUT'));
 assert.equal(await page.locator('.tiles').count(),0);
 assert.deepEqual(failures,[]);
 await page.close();
 }
 console.log('PASS admin + user, mobile, queue, quota, logout');
 }finally{await browser.close()}
})()
