// The health page of volunteers and community leaders, on the real page with a fake database.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),type={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp'};
function fake(role){
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'});
 // 130 targets in the community, 3 not screened; the leader's own houses hold two screened people.
 const people=Array.from({length:130},(_,i)=>({source_pcucode:'T',source_pid:i+1,display_name:'ตัวอย่าง '+(i+1),age_years:i%2?70:42,life_stage:i%2?'ผู้สูงอายุ':'วัยทำงาน',screening_route:i%2?'elderly_60_plus':'ncd_35_59',
  house_no:String(i+1),moo:'3',community:'ทดสอบ',volunteer_pid:i<2?9:8,screened_current_fy:i<127,latest_screened_on:i<127&&i!==121?today:null,has_dm:i===121,has_ht:i===129||i===121,ncd_target:i!==128,
  elderly9_completed_current_fy:i%2===1&&i<121,elderly9_status_current_fy:i%2===1&&i<121?'complete':i===123||i===125?'in_progress':'not_started',elderly9_completed_domains_current_fy:i===125?4:0,latest_elderly9_screened_on:today,assignment_status:'assigned'}));
 window.calls=[];window.failList=false;
 const profile={user_id:'u1',role,active:true,community:'ทดสอบ',volunteer_pid:9,display_name:'ผู้ทดสอบ',must_change_password:false};
 const rpc=async(name,a={})=>{
  window.calls.push([name,a]);
  if(name==='svc_booking_home_v272')return {data:{level:0}};
  if(name==='report_snapshot_v2033')return {data:{followup_open:a.p_scope==='community'?320:1,tasks:a.p_scope==='community'?[{task_type:'ncd',due:3,partial:0,target:130},{task_type:'elderly9',due:4,partial:1,target:65}]:[{task_type:'ncd',due:0,partial:0,target:2},{task_type:'elderly9',due:0,partial:0,target:0}]}};
  if(name==='ncd_field_worklist_page_v2196')return {data:{total:2,items:a.p_offset?[]:[{source_screen_id:'s1',kind:'bp',display_name:'ตัวอย่าง 5',house_no:'5',community:'ทดสอบ',screened_on:'2026-12-01',due_on:'2026-12-30',sbp:150,dbp:95,bp_days_consecutive:2},{source_screen_id:'s2',kind:'dtx',display_name:'ตัวอย่าง 6',house_no:'6',community:'ทดสอบ',screened_on:'2026-12-01',due_on:'2026-12-30',glucose_mg_dl:140,glucose_type:'fasting',fasting_dtx_count:0}]}};
  if(name==='screening_followup_worklist_v2195')return {data:Array.from({length:a.p_scope==='community'?a.p_offset?120:200:1},(_,i)=>({id:'f'+a.p_offset+i,source_pcucode:'T',source_pid:2+a.p_offset+i,display_name:'ตัวอย่าง '+(2+a.p_offset+i),house_no:'2',community:'ทดสอบ',domain_code:'mobility',priority:'orange',status:'open'}))};
  if(name==='elderly_ncd_reference_v2206')return {data:{}};
  if(name==='screening_plan_for_person_v2023'){
   const p=people.find(x=>x.source_pid===a.p_source_pid),old=p.screening_route==='elderly_60_plus',both=window.bothKnown;
   return {data:{source_pcucode:'T',source_pid:p.source_pid,display_name:p.display_name,age_years:p.age_years,age_months:p.age_years*12+2,route:p.screening_route,route_label:old?'NCD Screening ก่อน แล้วทำผู้สูงอายุ 9 ด้าน':'NCD Screening',record_mode:'production',dm_target:!both,ht_target:!both,
    ncd_status:both?'not_required':p.screened_current_fy?'complete':'required',elderly9_completed_current_fy:old&&p.elderly9_completed_current_fy,elderly9_status:old&&p.elderly9_completed_current_fy?'complete':'in_progress',latest_elderly9_screened_on:today,completed_domains:[]}};
  }
  if(name==='health_worklist_assignment_json_v2054'){
   if(window.failList)return {error:{message:'ทดสอบเครือข่ายล้มเหลว'}};
   let r=people.filter(p=>role==='admin'||a.p_scope==='community'||p.volunteer_pid===9);
   if(a.p_stage)r=r.filter(p=>p.life_stage===a.p_stage);if(a.p_search)r=r.filter(p=>p.display_name.includes(a.p_search));
   if(['due','field_targets'].includes(a.p_filter))r=r.filter(p=>!p.screened_current_fy);if(a.p_filter==='elderly_due')r=r.filter(p=>p.life_stage==='ผู้สูงอายุ'&&!p.elderly9_completed_current_fy);
   return {data:{filter:a.p_filter,rows:r.slice(a.p_offset,a.p_offset+a.p_limit),has_more:r.length>a.p_offset+a.p_limit}};
  }
  return {data:null,error:null};
 };
 const query=table=>{const result={data:table==='profiles'?profile:table==='health_ncd_history'?{screened_on:today,sbp:128,dbp:76,glucose_mg_dl:98,weight_kg:60,waist_cm:80}:[],error:null,count:0};const q=new Proxy(function(){},{get:(_,k)=>k==='then'?(ok,no)=>Promise.resolve(result).then(ok,no):['single','maybeSingle'].includes(k)?()=>Promise.resolve(result):()=>q,apply:()=>q});return q;};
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
   // The real status opens, not the incomplete row: finished people are shown as finished.
   const modal=t=>p.waitForFunction(x=>document.querySelector('.phc190-overlay')?.innerText.includes(x),t).then(()=>p.innerText('.phc190-overlay')),closeModal=()=>p.click('.phc190-close');
   const openRow=async n=>{await p.locator('#health-person-body tr',{hasText:n}).locator('.row-open').first().click();};
   await openRow('ตัวอย่าง 129');let form=await modal('เปิดคัดกรองเบาหวาน');assert.doesNotMatch(form,/DM|HT|NCD|เดือน\)/);await closeModal();
   await openRow('ตัวอย่าง 129');await modal('เปิดคัดกรองเบาหวาน');await p.click('[data-open-ncd]');await p.waitForSelector('#ncd-form .thai-date');
   const shown=()=>p.innerText('#ncd-form .thai-date'),today=await p.inputValue('#ncd-form [name=screened_on]');assert.match(today,/^\d{4}-\d\d-\d\d$/);assert.match(await shown(),/^\d{1,2} [ก-๙]+ 25\d\d$/);
   if(process.env.SHOT){await p.locator('#ncd-form .thai-date').scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SHOT+'-date.png'});}
   await p.fill('#ncd-form [name=screened_on]','2026-12-05');assert.equal(await shown(),'5 ธันวาคม 2569');assert.equal(await p.evaluate(()=>new FormData(document.querySelector('#ncd-form')).get('screened_on')),'2026-12-05');
   await p.evaluate(()=>{document.querySelector('#ncd-form').elements.screened_on.value='2027-01-31';});assert.equal(await shown(),'31 มกราคม 2570');
   assert.equal(await p.locator('#ncd-form .thai-date').count(),1);await p.evaluate(()=>document.querySelector('#ncd-close').onclick());await ready(p,'ตัวอย่าง 128');
   // Done list: pages through the targets, every screened person once.
   await p.click('[data-health-tab=targets_done]');await ready(p,'ตัวอย่าง 1');assert.equal(await rows(p),100);
   await p.click('#health-load-more');await p.waitForFunction(()=>document.querySelector('#health-load-more').hidden);
   assert.equal(await rows(p),127);assert.equal(await p.evaluate(()=>new Set([...document.querySelectorAll('.health-person-name')].map(x=>x.textContent)).size),127);
   for(const [i,name] of [[0,'ปุ่ม'],[1,'ชื่อ']]){
    const row=p.locator('#health-person-body tr').first();await row.locator(i?'.health-person-name':'.row-open').click();
    form=await modal('ตรวจแล้วปีงบนี้');assert.match(form,/128\/76/);assert.match(form,/98 mg/);assert.doesNotMatch(form,/NCD|DM|HT|ต้องคัดกรอง/,name);
    if(!i){if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'-done.png'});
     await p.click('[data-repeat-ncd]');await p.waitForSelector('[data-repeat-cancel]');assert.equal(await p.locator('.phc190-overlay').count(),0);await p.click('[data-repeat-cancel]');assert.equal(await p.locator('#ncd-screen-card').isVisible(),false);}
    else await closeModal();
   }
   await p.locator('#health-person-body tr').nth(1).locator('.row-open').click();form=await modal('9 ด้านครบแล้ว');assert.match(form,/128\/76/);assert.doesNotMatch(form,/ทำ 9 ด้านต่อ/);await closeModal();
   await p.evaluate(()=>{bothKnown=true;});await p.locator('#health-person-body tr').nth(1).locator('.row-open').click();form=await modal('9 ด้านครบแล้ว');assert.match(form,/ไม่ต้องคัดกรองซ้ำ/);assert.doesNotMatch(form,/ต้องตรวจสุขภาพเบื้องต้น|NCD|DM/);await closeModal();await p.evaluate(()=>{bothKnown=false;});
   await p.click('[data-health-tab=targets]');await p.waitForFunction(()=>document.querySelectorAll('.health-person-name').length===50);
   // A finished person is not in the to-do list: offer everyone.
   await p.click('[data-health-tab=due]');await ready(p,'ตัวอย่าง 128');
   await p.fill('#health-search','ตัวอย่าง 77');await ready(p,'ไม่พบชื่อ');await p.click('[data-health-empty=all]');await p.waitForFunction(()=>document.querySelectorAll('.health-person-name').length===1);
   // Phone back button returns to the jobs, now with the community numbers.
   await p.goBack();await p.waitForSelector('#health-jobs:not([hidden])');
   await p.waitForFunction(()=>document.querySelector('[data-health-job-count=followup]').textContent==='320 เรื่อง');await p.click('[data-health-followup]');await p.waitForSelector('.fc2213 [data-scope=community][aria-pressed=true]');
   await p.waitForFunction(()=>document.querySelector('.fc2213 [data-loaded]')?.textContent==='200 คน · แสดง 200 จาก 320 เรื่อง');await p.click('.fc2213 [data-more]');await p.waitForFunction(()=>document.querySelector('.fc2213 [data-loaded]')?.textContent==='320 คน · 320 เรื่อง');await p.click('.fc2213 [data-close]');
   await p.waitForFunction(()=>/ยังไม่ตรวจ 3 คน/.test(document.querySelector('[data-health-job-count=ncd]').textContent));
   await p.click('[data-health-open=elderly_due]');await ready(p,'ตัวอย่าง 122');
   const step=n=>p.locator('#health-person-body tr',{hasText:n}).innerText();
   assert.match(await step('ตัวอย่าง 122'),/ตรวจสุขภาพเบื้องต้นก่อน/);assert.match(await step('ตัวอย่าง 124'),/ยังไม่เริ่ม 9 ด้าน[^]*เริ่ม 9 ด้านได้เลย[^]*ประเมิน 9 ด้าน/);
   const half=await step('ตัวอย่าง 126');assert.match(half,/4\/9[^]*ทำ 9 ด้านต่อ \(4\/9\)/);assert.doesNotMatch(half,/ก่อน|ได้เลย/);
   assert.match(await step('ตัวอย่าง 128'),/ตรวจเบาหวาน ความดันก่อน/);assert.match(await step('ตัวอย่าง 130'),/ตรวจเบาหวานก่อน/);assert.doesNotMatch(await p.innerText('#health-person-body'),/0\/9/);
   if(process.env.SHOT){await p.locator('#health-person-body tr').first().scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SHOT+'-step.png'});}
   await p.click('[data-health-tab=elderly_done]');await p.waitForFunction(()=>document.querySelectorAll('.health-person-name').length===60);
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
   await p.waitForFunction(()=>document.querySelector('[data-health-job-count=risk]').textContent==='2 งาน');assert.equal(await p.innerText('[data-health-job-count=followup]'),'1 เรื่อง');
   assert.deepEqual(await p.evaluate(()=>calls.filter(c=>c[0]==='ncd_field_worklist_page_v2196').map(c=>c[1].p_offset).slice(-1)),[1000000],'the health page count reads no names (the first page reads the rows due today)');
   if(process.env.SHOT){await p.locator('[data-health-followup]').scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SHOT+'-counts.png'});}
   await p.click('[data-health-proxy="#health-view-risk-followup"]');await p.waitForFunction(()=>document.querySelector('[data-nf-root]')?.innerText.includes('ตัวอย่าง 6'));
   const risk=await p.innerText('[data-nf-root]');assert.doesNotMatch(risk,/Home BP|DTX|FPG|NCD|JHCIS|2026-/);assert.match(risk,/วัดความดันที่บ้านครบ 2\/7/);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'-risk.png'});
   // Dates read day month year; the stored value stays yyyy-mm-dd.
   const thai=()=>new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date());
   await p.evaluate(()=>{const rpc=__PHC_SHARED_RUNTIME_V2035__.client.rpc;__PHC_SHARED_RUNTIME_V2035__.client.rpc=(n,a)=>n==='ncd_field_case_history_v2196'?Promise.resolve({data:[]}):rpc(n,a);});
   await p.click('[data-nf-open="s1:bp"]');await p.waitForSelector('.nf-entry-overlay .thai-date');assert.equal(await p.innerText('.nf-entry-overlay .thai-date'),thai());assert.match(await p.inputValue('.nf-entry-overlay [name=day]'),/^\d{4}-\d\d-\d\d$/);
   if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'-day.png'});await p.click('.nf-entry-overlay [data-nf-close]');
   await p.click('[data-nf-list-close]');
   await p.click('[data-health-followup]');await p.waitForFunction(()=>document.querySelector('.fc2213')?.innerText.includes('ตัวอย่าง 2'));assert.match(await p.innerText('.fc2213'),/1 คน · 1 เรื่อง/);await p.click('.fc2213 [data-close]');
   await p.click('[data-health-open=due]');await ready(p,'ตรวจครบแล้ว');assert.equal(await p.locator('[data-health-empty=community]').count(),0);
   console.log('PASS volunteer');
  })(),(async()=>{
   const p=await open('admin','health');await ready(p,'ตัวอย่าง 128');
   assert.equal(await p.locator('#health-jobs').isVisible(),false);assert(await p.locator('#health-worklist-start').isVisible());assert(await p.locator('#health-filter').isVisible());
   assert.match(await p.innerText('#health-person-body'),/DM/);await p.waitForFunction(()=>window.PHCFiveFeatures190);await p.locator('#health-person-body .row-open').first().click();await p.waitForFunction(()=>/NCD Screening/.test(document.querySelector('.phc190-overlay')?.innerText)&&/เดือน\)/.test(document.querySelector('.phc190-overlay').innerText));console.log('PASS admin page unchanged');
  })()]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
