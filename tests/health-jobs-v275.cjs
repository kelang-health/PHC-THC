// The health page of volunteers and community leaders, on the real page with a fake database.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),type={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp'};
function fake(role){
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'});
 // 130 targets in the community, 3 not screened; the leader's own houses hold two screened people.
 const people=Array.from({length:130},(_,i)=>({source_pcucode:'T',source_pid:i+1,display_name:'ตัวอย่าง '+(i+1),age_years:i%2?70:42,life_stage:i%2?'ผู้สูงอายุ':'วัยทำงาน',screening_route:i%2?'elderly_60_plus':'ncd_35_59',
  house_no:String(i+1),moo:'3',community:'ทดสอบ',volunteer_pid:i<2?9:8,screened_current_fy:i<127,latest_screened_on:i<127?today:null,has_dm:false,has_ht:i===129,ncd_target:i!==128,
  elderly9_completed_current_fy:i%2===1&&i<121,elderly9_status_current_fy:i%2===1&&i<121?'complete':'not_started',latest_elderly9_screened_on:today,assignment_status:'assigned'}));
 window.calls=[];window.failList=false;
 const profile={user_id:'u1',role,active:true,community:'ทดสอบ',volunteer_pid:9,display_name:'ผู้ทดสอบ',must_change_password:false};
 const rpc=async(name,a={})=>{
  window.calls.push([name,a]);
  if(name==='svc_booking_home_v272')return {data:{level:0}};
  if(name==='report_snapshot_v2033')return {data:{tasks:a.p_scope==='community'?[{task_type:'ncd',due:3,partial:0,target:130},{task_type:'elderly9',due:4,partial:1,target:65}]:[{task_type:'ncd',due:0,partial:0,target:2},{task_type:'elderly9',due:0,partial:0,target:0}]}};
  if(name==='health_worklist_assignment_json_v2054'){
   if(window.failList)return {error:{message:'ทดสอบเครือข่ายล้มเหลว'}};
   let r=people.filter(p=>role==='admin'||a.p_scope==='community'||p.volunteer_pid===9);
   if(a.p_stage)r=r.filter(p=>p.life_stage===a.p_stage);if(a.p_search)r=r.filter(p=>p.display_name.includes(a.p_search));
   if(['due','field_targets'].includes(a.p_filter))r=r.filter(p=>!p.screened_current_fy);if(a.p_filter==='elderly_due')r=r.filter(p=>p.life_stage==='ผู้สูงอายุ'&&!p.elderly9_completed_current_fy);
   return {data:{filter:a.p_filter,rows:r.slice(a.p_offset,a.p_offset+a.p_limit),has_more:r.length>a.p_offset+a.p_limit}};
  }
  return {data:null,error:null};
 };
 const query=table=>{const result={data:table==='profiles'?profile:[],error:null,count:0};const q=new Proxy(function(){},{get:(_,k)=>k==='then'?(ok,no)=>Promise.resolve(result).then(ok,no):['single','maybeSingle'].includes(k)?()=>Promise.resolve(result):()=>q,apply:()=>q});return q;};
 const session={user:{id:'u1',email:'t'},access_token:'x',refresh_token:'y',expires_at:Date.now()/1000+9999};
 const channel={on:()=>channel,subscribe:()=>channel,unsubscribe(){}};
 const client={rpc,from:query,channel:()=>channel,removeChannel(){},storage:{from:()=>({})},functions:{invoke:async()=>({data:null})},auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session.user}}),refreshSession:async()=>({data:{session}}),onAuthStateChange:f=>{setTimeout(()=>f('INITIAL_SESSION',session),0);return {data:{subscription:{unsubscribe(){}}}};}}};
 window.__PHC_SHARED_RUNTIME_V2035__={client,clientPromise:null,session:null,profile:null,profileUserId:null,profileAt:0,inflight:new Map(),cache:new Map(),authHooked:false,refreshPromise:null};
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const open=async(role,view)=>{
  const page=await (await browser.newContext({viewport:{width:360,height:780}})).newPage();page.setDefaultTimeout(8000);
  page.on('pageerror',e=>console.log('pageerror',role,e.message.slice(0,120)));
  await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!=='https://fixture.test')return r.abort();
   const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)?r.fulfill({contentType:type[path.extname(f)],body:fs.readFileSync(f)}):r.abort();});
  await page.addInitScript(fake,role);await page.goto('https://fixture.test/?view='+view);return page;
 };
 const rows=p=>p.locator('#health-person-body .health-person-name').count();
 const listCalls=p=>p.evaluate(()=>calls.filter(c=>c[0]==='health_worklist_assignment_json_v2054').length);
 const ready=(p,text)=>p.waitForFunction(t=>document.querySelector('#health-person-list').offsetParent&&document.querySelector('#health-person-body').innerText.includes(t),text);
 try{
  await Promise.all([(async()=>{
   // Refreshed directly on the health page: the buttons must work.
   const p=await open('staff','health');
   await p.waitForSelector('[data-health-job-count=ncd].done');
   assert.match(await p.innerText('[data-health-job-count=ncd]'),/ตรวจครบแล้ว/);assert.match(await p.innerText('[data-health-job-count=elderly]'),/ไม่มีคน/);
   assert.equal(await listCalls(p),0,'home reads no list');
   assert.equal(await p.locator('#health-worklist-start').isVisible(),false);assert.equal(await p.locator('#health-filter').isVisible(),false);
   if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'-home.png'});
   await p.click('[data-health-open=due]');await ready(p,'บ้านที่ฉันดูแล ตรวจครบแล้ว');
   await p.click('[data-health-empty=community]');await ready(p,'ตัวอย่าง 128');
   assert.equal(await rows(p),3);
   const text=await p.innerText('#health-person-body');
   assert.match(text,/ยังไม่ตรวจ 2 คน/);assert.match(text,/ควรตรวจเพิ่ม 1 คน/);assert.match(text,/เริ่มคัดกรอง/);assert.doesNotMatch(text,/DM|HT|NCD|personchronic/);
   if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'-list.png'});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert(await p.evaluate(()=>document.querySelector('#health-person-list').getBoundingClientRect().top+scrollY<620),'list is on the first screen');
   // Closing a form keeps the volunteer on the same list.
   await p.evaluate(()=>document.querySelector('#ncd-close').onclick());await ready(p,'ตัวอย่าง 128');assert.equal(await p.innerText('#health-list-title'),'คัดกรองเบาหวาน ความดัน');
   // Done list: pages through the targets, every screened person once.
   await p.click('[data-health-tab=targets_done]');await ready(p,'ตัวอย่าง 1');assert.equal(await rows(p),100);
   await p.click('#health-load-more');await p.waitForFunction(()=>document.querySelector('#health-load-more').hidden);
   assert.equal(await rows(p),127);assert.equal(await p.evaluate(()=>new Set([...document.querySelectorAll('.health-person-name')].map(x=>x.textContent)).size),127);
   await p.click('[data-health-tab=targets]');await p.waitForFunction(()=>document.querySelectorAll('.health-person-name').length===50);
   // A finished person is not in the to-do list: offer everyone.
   await p.click('[data-health-tab=due]');await ready(p,'ตัวอย่าง 128');
   await p.fill('#health-search','ตัวอย่าง 77');await ready(p,'ไม่พบชื่อ');await p.click('[data-health-empty=all]');await p.waitForFunction(()=>document.querySelectorAll('.health-person-name').length===1);
   // Phone back button returns to the jobs, now with the community numbers.
   await p.goBack();await p.waitForSelector('#health-jobs:not([hidden])');
   await p.waitForFunction(()=>/ยังไม่ตรวจ 3 คน/.test(document.querySelector('[data-health-job-count=ncd]').textContent));
   await p.click('[data-health-open=elderly_due]');await ready(p,'ตัวอย่าง 122');await p.click('[data-health-tab=elderly_done]');await p.waitForFunction(()=>document.querySelectorAll('.health-person-name').length===60);
   await p.click('#health-back');await p.waitForSelector('#health-jobs:not([hidden])');
   await p.fill('#health-search','ตัวอย่าง 99');await ready(p,'ตัวอย่าง 99');assert.equal(await rows(p),1);
   // From the overview card straight to the list; the menu button goes back to the jobs.
   await p.click('[data-portal-view=overview]');await p.evaluate(()=>{PHCSetHealthIntentV2058({filter:'due'});document.querySelector('[data-portal-view=health]').click();});
   await ready(p,'ตัวอย่าง 128');assert.equal(await p.innerText('#health-list-title'),'คัดกรองเบาหวาน ความดัน');
   await p.click('[data-portal-view=health]');await p.waitForSelector('#health-jobs:not([hidden])');
   // Failure shows a message and the page stays usable.
   await p.evaluate(()=>{failList=true;__PHC_SHARED_RUNTIME_V2035__.cache.clear();});
   await p.click('[data-health-open=due]');await ready(p,'ล้มเหลว');await p.evaluate(()=>{failList=false;});await p.click('[data-health-tab=targets]');await ready(p,'ตัวอย่าง 1');
   console.log('PASS community leader');
  })(),(async()=>{
   const p=await open('user','overview');await p.waitForSelector('#portal-nav [data-portal-view=health]:not([hidden])');await p.click('[data-portal-view=health]');
   await p.waitForSelector('[data-health-job-count=ncd].done');assert.equal(await p.locator('#health-staff-scope').isVisible(),false);
   await p.click('[data-health-open=due]');await ready(p,'ตรวจครบแล้ว');assert.equal(await p.locator('[data-health-empty=community]').count(),0);
   console.log('PASS volunteer');
  })(),(async()=>{
   const p=await open('admin','health');await ready(p,'ตัวอย่าง 128');
   assert.equal(await p.locator('#health-jobs').isVisible(),false);assert(await p.locator('#health-worklist-start').isVisible());assert(await p.locator('#health-filter').isVisible());
   assert.match(await p.innerText('#health-person-body'),/DM/);console.log('PASS admin page unchanged');
  })()]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
