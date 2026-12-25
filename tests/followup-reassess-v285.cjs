const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),shots=process.env.SHOT_DIR;
const row=(n,extra={})=>({id:'f'+n,name:n===1?'<i>คนทดสอบ 1</i>':'คนทดสอบ '+n,house:String(n),community:'ชุมชนทดสอบ',first:{unable:false,tug_seconds:15,fall_6m:false},first_at:'2026-10-05T03:00:00Z',times:0,last_status:null,last:null,last_note:null,last_at:null,last_mine:false,ready:true,ready_on:'2026-10-06',...extra});
const alertOf=r=>({id:r.id,source_pcucode:'0',source_pid:Number(r.id.slice(1)),display_name:r.name,house_no:r.house,community:r.community,followup_type:'elderly9',domain_code:'mobility',priority:'orange',status:'open',summary:'x',created_at:r.first_at});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const open=async(role,rows,{fail=false}={})=>{
  const p=await browser.newPage({viewport:{width:360,height:740}});p.on('pageerror',e=>{throw e;});
  await p.route('https://fixture.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);
   if(!f)return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><meta name=viewport content="width=device-width"><body></body>'});
   const body=f.startsWith('shared-runtime')?`export const getSharedProfile=async()=>({role:"${role}",active:true,community:"ชุมชนทดสอบ"}),invalidateShared=()=>{},sharedCall=async()=>({data:{}});`:f.startsWith('ncd-field')?'export const mountNcdFollowupList=()=>{};':fs.readFileSync(path.join(root,f),'utf8');
   return r.fulfill({contentType:'text/javascript; charset=utf-8',body});});
  await p.goto('https://fixture.test/');
  await p.evaluate(async([rows,alerts,fail])=>{window.calls=[];window.failSave=null;
   const m=await import('/screening-followup-center-v2213.mjs');
   await m.openFollowupCenter({auth:{},rpc:async(name,a)=>{calls.push([name,a]);
    if(name==='screening_followup_worklist_v2195')return{data:alerts};
    if(name==='followup_reassess_list_v285')return fail?{error:{message:'missing'}}:{data:structuredClone(rows)};
    if(name==='save_followup_reassess_v285'){if(failSave)return{error:{message:failSave}};const x=a.p_answers;return{data:{ok:true,status:x.unable||x.fall_6m||x.tug_seconds>=12?'observation':'normal'}};}
    if(name==='confirm_followup_reassess_v285')return{data:{ok:true,closed:a.p_ids}};return{data:{}};}},{});
  },[rows,rows.map(alertOf),fail]);
  await p.waitForSelector('[data-cards] article');return p;};
 const fits=async p=>assert(await p.evaluate(()=>{const d=document.querySelector('.fc2213');return d.scrollWidth<=d.clientWidth;}),'no sideways scroll');
 const shot=(p,n)=>shots?p.screenshot({path:path.join(shots,n+'.png')}):null;
 const saves=p=>p.evaluate(()=>calls.filter(c=>c[0]==='save_followup_reassess_v285').map(c=>c[1]));
 try{
  // Outside the pilot, or before the migration: nothing new, old list still works.
  for(const [rows,o] of [[[row(1)],{fail:true}]]){const p=await open('user',rows,o);assert.equal(await p.locator('[data-reassess-list],[data-redo]').count(),0);assert.equal(await p.locator('[data-open-detail]').count(),1);await p.close();}

  let p=await open('user',[row(1),row(2),row(3,{ready:false})]);
  await p.waitForSelector('[data-reassess-list]');assert.match(await p.innerText('[data-reassess-list]'),/เหลือ 3 คน/);
  assert.equal(await p.locator('[data-redo]').count(),2,'too soon has no button');await fits(p);await shot(p,'1-list');
  await p.click('[data-reassess-list]');assert.equal(await p.locator('.fr285 article i').count(),0,'name is escaped');await shot(p,'2-people');await fits(p);
  await p.click('[data-assess="f1"]');await fits(p);
  await p.click('[data-save]');assert.match(await p.innerText('[role=alert]'),/ข้อ 1/);
  await p.click('[data-able=yes]');await p.click('[data-save]');assert.match(await p.innerText('[role=alert]'),/จับเวลา/);
  // Tabs above are out of reach, and leaving with answers asks first.
  assert.equal(await p.isVisible('[data-tab=other]'),false);
  let asked=0,accept=false;p.on('dialog',d=>{asked++;return accept?d.accept():d.dismiss();});
  await p.click('.fr285 [data-back]');await p.click('[data-close]');await p.keyboard.press('Escape');assert.equal(asked,3);assert.equal(await p.getAttribute('[data-able=yes]','aria-pressed'),'true');
  await p.click('[data-timer]');await p.waitForTimeout(400);await p.click('[data-save]');assert.match(await p.innerText('[role=alert]'),/หยุดจับเวลา/);
  await p.click('[data-timer]');const s=Number(await p.inputValue('[data-seconds]'));assert(s>=.3&&s<3,'timer '+s);
  await p.fill('[data-seconds]','11.9');await p.click('[data-save]');assert.match(await p.innerText('[role=alert]'),/ข้อ 2/);
  await p.click('[data-fall=no]');await shot(p,'3-form');
  await p.evaluate(()=>failSave='boom');await p.click('[data-save]');await p.waitForFunction(()=>/คำตอบยังอยู่/.test(document.querySelector('[role=alert]').textContent));
  assert.equal(await p.inputValue('[data-seconds]'),'11.9');
  await p.evaluate(()=>failSave='REASSESS_TOO_SOON');await p.click('[data-save]');await p.waitForFunction(()=>/วันถัดไป/.test(document.querySelector('[role=alert]').textContent));
  await p.evaluate(()=>failSave=null);await p.click('[data-save]');await p.waitForSelector('[data-next]');
  assert.match(await p.innerText('.fr285'),/ดีขึ้น[\s\S]*รอเจ้าหน้าที่ยืนยัน/);await shot(p,'4-result');
  assert.deepEqual((await saves(p)).at(-1),{p_followup_id:'f1',p_answers:{unable:false,fall_6m:false,tug_seconds:11.9},p_note:''});
  await p.click('[data-next]');assert.match(await p.innerText('[data-group=confirm]'),/ดีขึ้นแล้ว 1/);assert.equal(await p.locator('[data-confirm]').count(),0);
  await p.click('.fr285 [data-back]');assert.equal(asked,3,'nothing to lose after saving');assert(await p.isVisible('[data-tab=other]'));assert.match(await p.innerText('[data-reassess-list]'),/เหลือ 2 คน/);assert.equal(await p.locator('[data-redo]').count(),1);
  // Person card opens the same form; "cannot" hides the walk and sends no time.
  await p.click('[data-redo]');await p.click('[data-able=no]');assert.equal(await p.isVisible('[data-walk]'),false);await p.click('[data-fall=yes]');await p.click('[data-save]');await p.waitForSelector('[data-next]');
  assert.match(await p.innerText('.fr285'),/ยังมีความเสี่ยง[\s\S]*1669/);assert.deepEqual((await saves(p)).at(-1).p_answers,{unable:true,fall_6m:true});await p.close();

  const done={times:1,last_status:'normal',last:{unable:false,tug_seconds:9,fall_6m:false},last_at:'2026-12-25T03:00:00Z'};
  p=await open('staff',[row(1,done),row(2,done),row(3,{...done,last_mine:true}),row(4,{...done,last_status:'observation'})]);
  await p.waitForSelector('[data-reassess-list]');assert.match(await p.innerText('[data-reassess-list]'),/รอยืนยัน 3/);
  await p.click('[data-reassess-list]');assert.equal(await p.locator('.pick').count(),2,'own work cannot be picked');assert(await p.isDisabled('[data-confirm]'));
  await p.locator('.pick input').first().check();await p.click('[data-confirm]');
  assert.equal(await p.evaluate(()=>calls.filter(c=>c[0].startsWith('confirm')).length),0,'needs a second press');await shot(p,'5-staff');await fits(p);
  await p.click('[data-confirm]');await p.waitForFunction(()=>/ปิดงานแล้ว 1 คน/.test(document.querySelector('[role=status]').textContent));
  assert.equal(await p.locator('.pick').count(),1);await p.click('.fr285 [data-back]');assert.equal(await p.locator('[data-cards] article').count(),3);await p.close();

  // Leader: own houses show what is left; the long list can be searched without hiding a ticked person.
  p=await open('staff',Array.from({length:12},(_,i)=>row(i+1,i>9?{}:done)),{});await p.waitForSelector('[data-reassess-list]');
  await p.click('[data-scope=self]');await p.waitForFunction(()=>/เหลือ 2 คน/.test(document.querySelector('[data-reassess-list]')?.innerText));
  await p.click('[data-scope=community]');await p.waitForFunction(()=>/รอยืนยัน 10/.test(document.querySelector('[data-reassess-list]')?.innerText));
  await p.click('[data-reassess-list]');await p.locator('.pick input').nth(1).check();await p.fill('[data-find]','ทดสอบ 10');
  assert.equal(await p.locator('.fr285 article:visible').count(),2,'match and ticked');assert.match(await p.innerText('[role=status]'),/พบ 1 คน/);
  await p.fill('[data-find]','ไม่มีชื่อนี้');assert.equal(await p.locator('.fr285 article:visible').count(),1);await fits(p);await shot(p,'6-search');
  await p.click('[data-group=todo]');assert.equal(await p.locator('.fr285 article:visible').count(),2);await p.close();

  // "Fell" before and "did not fall" now needs a second answer; a slower walk is shown in the result and the list.
  const recent=new Date(Date.now()-60*864e5).toISOString(),old=new Date(Date.now()-300*864e5).toISOString();
  p=await open('user',[row(1,{first:{unable:false,tug_seconds:25.7,fall_6m:true},first_at:recent}),row(2,{first:{unable:false,tug_seconds:25.7,fall_6m:true},first_at:old})]);await p.waitForSelector('[data-redo]');
  await p.locator('[data-redo]').first().click();await p.click('[data-able=yes]');await p.fill('[data-seconds]','30.4');assert.equal(await p.isVisible('[data-check]'),false);
  await p.click('[data-fall=no]');assert(await p.isVisible('[data-check]'));await p.click('[data-save]');assert.match(await p.innerText('[role=alert]'),/ถามยืนยัน/);assert.equal((await saves(p)).length,0);await fits(p);await shot(p,'7-check');
  await p.click('[data-sure=no]');assert.equal(await p.getAttribute('[data-fall=yes]','aria-pressed'),'true');assert.equal(await p.isVisible('[data-check]'),false);
  await p.click('[data-fall=no]');await p.click('[data-sure=yes]');await p.click('[data-save]');await p.waitForSelector('[data-next]');
  assert.match(await p.innerText('.fr285'),/ช้ากว่าครั้งแรก 4\.7 วินาที/);assert.equal((await saves(p))[0].p_answers.fall_6m,false);await shot(p,'8-slower');
  await p.click('[data-next]');await p.locator('[data-redo]').click();assert.equal(await p.locator('[data-check]').count(),0,'older than six months');await p.click('[data-able=no]');await p.click('[data-fall=no]');await p.click('[data-save]');await p.waitForSelector('[data-next]');assert.equal(await p.locator('.slower').count(),0);
  await p.click('[data-next]');await p.click('[data-reassess-list]');await p.click('[data-group=risk]');assert.equal(await p.locator('.slower').count(),1);
  assert.deepEqual(await p.evaluate(async()=>{const m=await import('/followup-reassess-v285.mjs'),d=x=>[x.getFullYear(),x.getMonth()+1,x.getDate()].join('-');return [m.slowerBy({tug_seconds:15},{tug_seconds:15.9}),m.slowerBy({tug_seconds:15},{tug_seconds:16}),m.slowerBy({unable:true},{tug_seconds:16}),d(m.sixMonthsAgo(new Date(2026,7,31))),d(m.sixMonthsAgo(new Date(2026,11,25)))];}),[0,1,0,'2026-2-28','2026-6-25']);await p.close();

  p=await open('admin',[row(1,done),row(2)]);await p.waitForSelector('[data-reassess-list]');assert.equal(await p.locator('[data-redo]').count(),0);
  await p.click('[data-reassess-list]');await p.click('[data-group=todo]');assert.equal(await p.locator('[data-assess]').count(),0);await p.close();
  console.log('PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
