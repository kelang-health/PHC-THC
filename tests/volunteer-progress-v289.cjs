// Synthetic names only. Real modules in a real browser: roles, totals, levels, one load, picture, phone width.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..');
const types={'.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.css':'text/css'};
const csp=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/Content-Security-Policy"\s+content="([^"]+)"/)||[])[1];
const server=http.createServer((q,r)=>{const p=new URL(q.url,'http://x').pathname;
 if(p==='/'){r.setHeader('Content-Type','text/html; charset=utf-8');return r.end(`<!doctype html><html lang="th"><head>${csp?`<meta http-equiv="Content-Security-Policy" content="${csp}">`:''}<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/field-mobile.css"></head><body class="app-ready"><main><section class="card" data-portal-panel="work"><div data-field200-host></div></section></main></body></html>`);}
 if(p==='/shared-runtime-v2035.mjs'){r.setHeader('Content-Type','text/javascript');return r.end(`const kept=new Map();export const invalidateShared=()=>{},getSharedProfile=async()=>window.fixture.profile,getSharedSupabase=async()=>({rpc:(n,a)=>window.fixture.rpc(n,a)}),bindPortalActivation=(k,f)=>f(),isPortalViewActive=()=>true,sharedCall=async(k,f,t)=>{if(kept.has(k))return kept.get(k);const v=await f();if(t>=300000)kept.set(k,v);return v;};`);}
 const f=path.join(root,p.slice(1));if(!fs.existsSync(f)){r.writeHead(404);return r.end();}r.setHeader('Content-Type',types[path.extname(f)]||'text/plain');r.end(fs.readFileSync(f));});
(async()=>{
 await new Promise(d=>server.listen(0,'127.0.0.1',d));
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'});
 try{for(const [role,width] of [['staff',390],['admin',1280]]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Content Security/i.test(m.text()))errors.push(m.text());});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  // The whole Work page is the real one; only the signed-in person and the server answers are made up.
  const mount=wide=>page.evaluate(async({role,wide})=>{
   window.M=await import('/volunteer-progress-v289.mjs');window.calls=0;window.lists=[];
   const done=[0,10,11,16,17,18,20],tasks=[],volunteers=Array.from({length:role==='admin'?70:14},(_,i)=>({volunteer_pid:i+1,display_name:'นางทดสอบ นามสมมติ '+(i+1),community:role==='admin'&&i%2?'ชุมชนสอง':'ชุมชนหนึ่ง',target:20,complete:1,partial:0,due:0}));
   // Split over two jobs: all jobs must be their sum, never the older figure (1) in the report.
   volunteers.forEach((v,i)=>{const d=done[i%7];tasks.push([v.volunteer_pid,'elderly9',15,Math.min(d,15),i%7===0?1:0],[v.volunteer_pid,'child_development',5,Math.max(0,d-15),0]);});
   window.fixture={profile:{role,user_id:role,active:true,community:'ชุมชนหนึ่ง'},rpc:async(n,a)=>{
    if(n==='report_snapshot_v2033')return {data:{period_start:'2026-10-01',snapshot_generated_at:'2026-12-26T00:00:00Z',scope_label:'ทดสอบ',tasks:[{task_type:'elderly9',task_label:'ผู้สูงอายุ 9 ด้าน',target:1000,complete:500,partial:100,due:400},{task_type:'ncd',task_label:'คัดกรองเบาหวาน ความดัน',target:200,complete:50,partial:0,due:150}],communities:[],volunteers}};
    if(n==='field_volunteer_tasks_v289'){window.calls++;if(window.fail)return {error:{message:'offline'}};return {data:{counted_at:'2026-12-26T01:00:00Z',rows:tasks.concat(window.extra||[])}};}
    if(/^field_work_list/.test(n)){window.lists.push(a);return {data:[]};}
    return {data:[]};}};
   localStorage.setItem('phc.field.scope',wide?'community':'self');localStorage.setItem('phc.care.scope',wide?'community':'self');
   window.__PHC_FIELD_WORK_V200__=false;await (await import('/field-work-reporting-v200.mjs')).initFieldWorkReportingV200();
  },{role,wide}).then(()=>page.locator('[data-vp-body] [data-volunteer], [data-vp-retry]').first().waitFor());
  if(role==='staff'){await mount(false);assert.equal(await page.locator('[data-vp-tools] select, [data-vp-jobs], [data-vp-jump]').count(),0);await page.locator('[data-vp-body] [data-volunteer]').first().waitFor();assert.match(await page.locator('[data-vp-tools]').innerText(),/ชุมชนของฉัน/);await page.reload();}
  await mount(true);const pick=k=>page.locator(`[data-vp-jobs] [data-task="${k}"]`).click();
  // Every job has its number at once, a missing or empty job is said in words, and the total is the jobs added up.
  const tile=k=>page.locator(`[data-vp-jobs] [data-task="${k}"]`);assert.deepEqual(await page.locator('[data-vp-jobs] button').evaluateAll(b=>b.map(x=>x.dataset.task)),['','ncd','growth','child_development','elderly9']);
  assert.match(await tile('elderly9').innerText(),/เสร็จ 500 จาก 1,000 · ค้าง 500 \(ทำบางส่วน 100\)[\s\S]*50\.0%/);assert.match(await tile('').innerText(),/เสร็จ 550 จาก 1,200/);assert.match(await tile('growth').innerText(),/ไม่มีกลุ่มเป้าหมาย/);assert.doesNotMatch(await page.locator('[data-volunteer-progress]').innerText(),/elderly9|growth|undefined|NaN/);assert.match(await page.locator('[data-vp-basis]').innerText(),/ยังไม่มี อสม\./);
  const n=role==='admin'?10:2,row=page.locator('[data-vp-body] tr'),lv=k=>page.locator(`[data-level=${k}]`),make=page.locator('[data-vp-make]'),st=page.locator('[data-vp-status]');
  assert.equal(await row.count(),n*7);assert.equal(await page.evaluate(()=>calls),1,'one request');
  for(const [k,c] of [['help',2],['follow',2],['near',1],['pass',2]])assert.match(await lv(k).innerText(),new RegExp(`\\n${c*n} คน`),k);
  assert.equal(await page.locator('[data-vp-community]').count(),role==='admin'?1:0);
  if(role==='admin'){await make.click();assert.match(await st.innerText(),/ใส่ชื่อได้ 40 คน/);await page.selectOption('[data-vp-community]','ชุมชนสอง');assert.equal(await row.count(),35);assert.match(await tile('elderly9').innerText(),/จาก 525 /);assert.match(await page.locator('[data-vp-basis]').innerText(),/เฉพาะชุมชนสอง/);}
  await make.click();const box=page.locator('[data-vp-picture]');await box.locator('img').waitFor();
  assert.match(await box.innerText(),/แชตส่วนตัว/);assert(await box.locator('img').evaluate(i=>i.decode().then(()=>i.naturalWidth===1080)));
  if(process.env.SHOT){fs.writeFileSync(`${process.env.SHOT}-${role}.png`,Buffer.from((await box.locator('img').getAttribute('src')).split(',')[1],'base64'));await page.screenshot({path:`${process.env.SHOT}-${role}-page.png`,fullPage:role==='staff'});}
  const tall=await box.locator('img').evaluate(i=>i.naturalHeight);
  await box.getByText('ไม่มีชื่อ',{exact:true}).click();await page.waitForFunction(h=>document.querySelector('[data-vp-picture] img')?.naturalHeight<h,tall);
  assert.match(await box.innerText(),/ไม่มีชื่อบุคคล/);
  if(process.env.SHOT)fs.writeFileSync(`${process.env.SHOT}-${role}-noname.png`,Buffer.from((await box.locator('img').getAttribute('src')).split(',')[1],'base64'));
  // The short picture: only those below target are named, and the total stays that of everyone.
  await box.getByText('เฉพาะคนที่ยังไม่ถึงเป้า',{exact:true}).click();await box.locator('img').waitFor();assert.match(await box.innerText(),/แชตส่วนตัว/);
  const some=await box.locator('img').evaluate(i=>i.decode().then(()=>[i.naturalHeight,i.alt]));assert(some[0]<tall,'shorter');assert.match(some[1],/คนที่ยังไม่ถึงเป้า ทำแล้ว 460 จาก 700 งาน|คนที่ยังไม่ถึงเป้า ทำแล้ว 184 จาก 280 งาน/);
  if(process.env.SHOT)fs.writeFileSync(`${process.env.SHOT}-${role}-short.png`,Buffer.from((await box.locator('img').getAttribute('src')).split(',')[1],'base64'));
  // Choosing "without names" removes the named picture and its buttons in the same moment, also when drawing is slow or fails.
  const at=()=>page.evaluate(()=>{const b=document.querySelector('[data-vp-picture]');return {img:!!b.querySelector('img'),buttons:b.querySelectorAll('button').length,hidden:b.hidden};});
  await box.getByText('มีชื่อทุกคน',{exact:true}).click();await page.waitForFunction(h=>document.querySelector('[data-vp-picture] img')?.naturalHeight===h,tall);
  await page.evaluate(()=>{window.realBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(f,t){window.go=()=>window.realBlob.call(this,f,t);};});
  await box.getByText('ไม่มีชื่อ',{exact:true}).click();assert.deepEqual(await at(),{img:false,buttons:0,hidden:false});
  await page.waitForFunction(()=>window.go);await page.evaluate(()=>go());await box.locator('img').waitFor();assert.match(await box.innerText(),/ไม่มีชื่อบุคคล/);
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'ไม่มีชื่อ');
  await page.evaluate(()=>{HTMLCanvasElement.prototype.toBlob=f=>f(null);});await box.getByText('มีชื่อทุกคน',{exact:true}).click();await st.getByText('สร้างภาพไม่สำเร็จ').waitFor();
  assert.deepEqual(await at(),{img:false,buttons:0,hidden:true});assert.equal(await make.isEnabled(),true);
  await page.evaluate(()=>{HTMLCanvasElement.prototype.toBlob=window.realBlob;});await make.click();await box.locator('img').waitFor();
  // Boxes added above later do not push the button down, and it is there once.
  assert.equal(await page.evaluate(async()=>{const p=document.querySelector('[data-portal-panel=work]');for(let i=0;i<3;i++){p.insertAdjacentHTML('afterbegin','<div style="height:600px">x</div>');await new Promise(r=>setTimeout(r));}return p.firstElementChild.matches('[data-vp-jump]')&&document.querySelectorAll('[data-vp-jump]').length;}),1);
  await page.evaluate(()=>scrollTo(0,0));await page.locator('[data-vp-jump]').click();await page.waitForFunction(()=>{const t=document.querySelector('[data-volunteer-progress]').getBoundingClientRect().top;return t>=0&&t<200;});
  await lv('near').click();assert.equal(await box.isHidden(),true,'an old picture never stays beside a new choice');assert.equal(await lv('near').getAttribute('aria-pressed'),'true');
  await make.click();await box.locator('img').waitFor();assert.equal(await box.getByText('เฉพาะคนที่ยังไม่ถึงเป้า').count(),0,'no short picture inside one level');await lv('near').click();
  // One job, and a failed load that never shows the older figures.
  await page.reload();await page.evaluate(()=>{window.fail=true;window.extra=[[1,'ncd',10,10,0],[2,'ncd',10,8,1],[2,'growth',2,0,0],[99,'ncd',4,1,0]];});await mount(true);
  assert.match(await row.innerText(),/ไม่สำเร็จ/);assert.equal(await make.isDisabled(),true);await page.evaluate(()=>window.fail=false);await page.locator('[data-vp-retry]').click();await page.locator('[data-vp-body] [data-volunteer]').first().waitFor();
  await pick('ncd');await page.waitForFunction(()=>document.querySelectorAll('[data-vp-body] tr').length===3);
  assert.match(await row.nth(0).innerText(),/รอรีเฟรช/);assert.match(await row.nth(1).innerText(),/ต้องติดตาม/);
  assert.equal(await tile('ncd').getAttribute('aria-pressed'),'true');await page.locator('[data-vp-list]').click();assert.equal(await page.evaluate(()=>lists.pop().p_task_type),'ncd');await page.locator('.field200-close').click();
  await pick('growth');assert.equal(await row.count(),1);
  assert.equal(await page.evaluate(()=>calls),2,'one failed, one kept');
  await pick('ncd');await page.evaluate(()=>{lists=[];});await row.nth(1).locator('button').click();assert.deepEqual(await page.evaluate(()=>[lists[0].p_volunteer_pid,lists[0].p_task_type]),[2,'ncd']);
  await page.locator('.field200-close').click();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');
  assert.equal(await page.evaluate(()=>M.progressRows([{volunteer_pid:1,display_name:'a'}],'',[[1,'ncd',9000,8000,0],[1,'growth',1000,996,0]])[0].level.key),'near');
  assert.deepEqual(errors,[]);console.log('PASS volunteer progress',role,width);
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
