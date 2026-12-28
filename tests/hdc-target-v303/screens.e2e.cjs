// The new target rule on the real page with a made-up server. Run: NODE_PATH=$(npm root -g) node tests/hdc-target-v303/screens.e2e.cjs
// SHOTS=<folder> also saves pictures; PRB_ROOT=<older copy> with RULE=old takes the "before" ones.
const assert=require('node:assert/strict'),H=require('../prb-v294/harness.cjs');
const RULE=process.env.RULE||'new',SHOTS=process.env.SHOTS,NEW=RULE==='new';
const T=[];const test=(n,f)=>T.push([n,f]);let site;
const open=(who,o={})=>site.open(who,{server:true,init:`window.fakeHdc='${RULE}'`,context:SHOTS?{deviceScaleFactor:2}:{},...o});
const shot=async(p,name,loc)=>{if(!SHOTS)return;await p.waitForTimeout(500);await (loc||p).screenshot({path:`${SHOTS}/${name}-${RULE}.png`});};
const plan=async(p,pid,seed=null)=>{await p.evaluate(([pid,seed])=>{window.PHCFiveFeatures190.openAgeScreening('TEST',pid,'สมมติ',seed);},[pid,seed]);const m=p.locator('.phc190-modal').last();await m.locator('.phc190-step,.phc190-note').first().waitFor();await p.waitForTimeout(400);return m;};
const says=(m,...w)=>m.innerText().then(t=>{for(const x of w)assert.ok(t.includes(x),`"${x}" is not in: ${t.slice(0,400)}`);});
const never=(m,...w)=>m.innerText().then(t=>{for(const x of w)assert.ok(!t.includes(x),`"${x}" is in: ${t.slice(0,400)}`);});
test('the NCD button says how many for each disease',async()=>{
 for(const who of ['vhv','chair','officer']){const p=await open(who,{url:'?view=work'}),b=p.locator('[data-portal-panel=work] .field200-job[data-task=ncd]').first();await b.waitFor();
  if(NEW){const t=await b.locator('[data-diseases]').innerText();assert.match(t,/เบาหวาน \d+ จาก \d+\s+ความดัน \d+ จาก \d+/);
   assert.ok(await b.evaluate(e=>{const r=[...e.querySelectorAll('span>b,span>small,progress')].map(x=>x.getBoundingClientRect());return r.every((x,i)=>!i||x.top>=r[i-1].bottom-1);}),who+' lines do not overlap');}
  for(const o of await p.locator('.field200-job:not([data-task=ncd]) [data-diseases]').all())assert.fail('other jobs have no disease line');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),who+' fits the screen');
  await b.scrollIntoViewIfNeeded();await shot(p,'work-'+who);await p.context().close();}
});
test('the list of work says who waits for a birthday and leaves out who counts next year',async()=>{
 const p=await open('vhv',{url:'?view=work'});await p.locator('.field200-job[data-task=ncd]').first().click();const box=p.locator('[data-field-list-body]');await box.locator('tr').nth(3).waitFor();
 const t=await box.innerText();if(NEW){assert.ok(t.includes('รอครบ 35 ปี 31/12'));assert.ok(!t.includes('สมมติ นวล'));}await shot(p,'list');await p.context().close();
});
test('results page: a target for each disease',async()=>{
 const p=await open('chair');await p.locator('.prb-home [data-chair]').filter({hasText:'ผลคัดกรอง'}).first().click();await p.locator('[data-job=ncd]').click();await p.locator('[data-item=bp]').waitFor();
 if(NEW)for(const k of ['bp','dm'])assert.match(await p.locator(`[data-own=${k}]`).innerText(),/ตรวจแล้ว \d+ จาก \d+ คน/);
 await shot(p,'results');await p.context().close();
});
test('the form explains a birthday after or before 1 January',async()=>{
 const p=await open('vhv');await p.waitForFunction(()=>window.PHCFiveFeatures190?.openAgeScreening);
 if(NEW){
  let m=await plan(p,14);await says(m,'ครบ 35 ปีหลัง 1 ม.ค.','นับเป้าปีหน้า');await never(m,'มีโรคเดิม');assert.equal(await m.locator('[data-open-ncd]').count(),1);await shot(p,'form-late',m);
  m=await plan(p,15);await says(m,'รอครบ 35 ปี วันที่','อยู่ในเป้าปีนี้');await never(m,'ไม่ถูกนับเป็นเป้าหมาย');await shot(p,'form-wait',m);
  m=await plan(p,17);await says(m,'รอครบ 60 ปี วันที่');
  m=await plan(p,13);await says(m,'ครบ 60 ปีหลัง 1 ม.ค.','ยังไม่นับเป้าปีนี้');
 }else{await shot(p,'form-late',await plan(p,14));await shot(p,'form-wait',await plan(p,15));}
 await p.context().close();
});
test('the form without the new keys reads as before',async()=>{
 const p=await open('vhv');await p.waitForFunction(()=>window.PHCFiveFeatures190?.openAgeScreening);const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'}).format(new Date());
 const seed=o=>({plan_date:day,age_years:50,age_months:600,route:'ncd_35_59',has_dm:false,has_ht:false,dm_target:true,ht_target:true,...o});
 await says(await plan(p,1,seed({has_dm:true,has_ht:true,dm_target:false,ht_target:false})),'เป็นเบาหวานและความดันสูงอยู่แล้ว');await says(await plan(p,1,seed({})),'ต้องคัดกรองเบาหวานและความดัน');
 // diagnosed this year: has the disease, still in the target
 await says(await plan(p,1,seed({has_dm:true})),'ต้องคัดกรองเบาหวานและความดัน');
 const m=await plan(p,1,seed({has_dm:true,dm_target:false}));await says(m,'เป็นเบาหวานอยู่แล้ว');assert.equal(await m.locator('[data-next-year],[data-waiting]').count(),0);await p.context().close();
});
test('house page: no work left, counted next year',async()=>{
 const p=await open('vhv');await p.locator('#prb-bar button:has-text("ค้นหา")').click();await p.locator('#prb-q').fill('30');await p.locator('.prb-search button').click();await p.locator('.prb-sheet .prb-pick').first().click();await p.locator('[data-prb-visit]').waitFor();
 const card=p.locator('[data-hq-member="TEST:14"]');await card.waitFor();await p.waitForTimeout(500);if(NEW)assert.match(await card.innerText(),/นับเป้าปีหน้า/);await shot(p,'house');await p.context().close();
});
(async()=>{site=await H.start();let bad=0;const [k,of]=(process.env.PART||'0/1').split('/').map(Number);for(const [i,[n,f]] of T.entries()){if(i%of!==k)continue;try{await f();console.log('ok   '+n);}catch(e){bad++;console.log('FAIL '+n+'\n  '+String(e.stack||e).slice(0,900));}}
 if(site.errors.length){bad++;console.log('page err',site.errors.slice(0,5));}await site.stop();process.exit(bad?1:0);})();
