const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/acer/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.join(__dirname,'..'),file=path.join(root,'result-card-v284.mjs'),shots=process.env.SHOTS;
(async()=>{
 const {growthCard,developmentCard,elderlyCard,moodCard,ncdCard}=await import(pathToFileURL(file));
 const at='2026-12-25',row=(m,l)=>m.rows.find(r=>r.label.includes(l));
 const child={age_months:27,overall_code:'needs_followup',weight_for_age:{level:3,label:'น้ำหนักตามเกณฑ์'},height_for_age:{level:1,label:'เตี้ย'},weight_for_height:{level:3,label:'สมส่วน'},high_good_proportionate:false};
 const g=growthCard({nutrition:child,weight:11.2,height:81.5,name:'เด็กทดสอบ',date:at});
 assert.deepEqual(g.rows.map(r=>r.value),['ยังไม่เข้าเกณฑ์','ตามเกณฑ์','เตี้ย','สมส่วน']);
 assert.equal(g.age,'อายุ 2 ปี 3 เดือน');assert.equal(g.date,'25 ธันวาคม 2569');assert.ok(!g.sent);
 // Six years and over has no weight-for-age row; values off the chart ask for a new measurement.
 assert.equal(growthCard({nutrition:{...child,age_months:80,weight_for_age:undefined},weight:20,height:110}).rows.length,3);
 const off=growthCard({nutrition:{age_months:19,overall_code:'reference_unavailable',height_for_age:{level:5,label:'สูง'},high_good_proportionate:false},weight:94,height:98,name:'เด็กทดสอบ'});
 assert.equal(row(off,'สูงดีสมส่วน').value,'ยังสรุปไม่ได้');assert.match(off.read,/ซ้ำ/);assert.doesNotMatch(off.read,/ดีกว่าเกณฑ์/);

 const base={screened_on:at,sbp:118,dbp:76,glucose_mg_dl:92,glucose_type:'fasting',bmi:21.5,waist_cm:75,pulse:72,smoker:false,alcohol_risk:false,exercise_sufficient:true,severity:'normal',cvd_risk_eligible:true,cvd_risk_percent:4.2,mental_2q_status:'assessed',mental_2q_result:false};
 const p={display_name:'ผู้รับบริการทดสอบ',age_years:52,gender:'หญิง'},ncd=(s,q={})=>ncdCard({...base,...s},{...p,...q});
 assert.equal(ncd({}).tone,'good');assert.equal(ncd({}).next.length,0);
 for(const [s,d,v] of [[129,79,'ปกติ'],[130,79,'เริ่มสูง'],[128,80,'เริ่มสูง'],[140,70,'สูง'],[120,90,'สูง'],[180,90,'สูงมาก'],[150,110,'สูงมาก'],[88,65,'ค่อนข้างต่ำ'],[100,58,'ค่อนข้างต่ำ']])assert.equal(row(ncd({sbp:s,dbp:d}),'ความดัน').value,v,`${s}/${d}`);
 for(const [v,t,x] of [[69,'fasting','ต่ำ'],[99,'fasting','ปกติ'],[100,'fasting','เริ่มสูง'],[126,'fasting','สูง'],[109,'random','ปกติ'],[110,'random','ควรตรวจซ้ำ'],[200,'random','สูงมาก']])assert.equal(row(ncd({glucose_mg_dl:v,glucose_type:t}),'น้ำตาล').value,x,`${t} ${v}`);
 assert.equal(row(ncd({glucose_mg_dl:null,glucose_type:'unknown'}),'น้ำตาล').value,'ไม่ได้ตรวจ');
 assert.equal(row(ncd({waist_cm:80}),'รอบเอว').value,'เกินเกณฑ์');assert.equal(row(ncd({waist_cm:89.9},{gender:'ชาย'}),'รอบเอว').value,'ไม่เกินเกณฑ์');
 // One reading of 180 counts even when the average is lower.
 const peak=ncd({sbp:172,dbp:100,sbp_first:184,dbp_first:102,sbp_repeat:160,dbp_repeat:98,severity:'urgent'});
 assert.match(peak.next[0],/ทันที/);assert.ok(peak.sent);
 // People who already have the disease are not told to be tested for it.
 const known=ncd({glucose_mg_dl:150,sbp:150,severity:'alert',known_ncd:true},{has_dm:true,has_ht:true});
 assert.doesNotMatch(known.next.join(),/ยืนยัน|ยังไม่ได้แปลว่าเป็นโรค/);assert.match(known.next.join(),/กินยาตามแพทย์สั่ง/);
 // Mental health is never dropped behind other advice; the database opens its follow-up.
 const mood=ncd({sbp:150,glucose_mg_dl:150,cvd_risk_percent:25,severity:'alert',mental_2q_result:true});
 assert.match(mood.next.join(),/สุขภาพจิต/);assert.doesNotMatch(mood.read,/จิต/);
 const quiet=ncd({mental_2q_result:true});assert.equal(quiet.tone,'refer');assert.ok(quiet.sent);
 assert.equal(row(ncd({exercise_sufficient:false,severity:'risk'}),'พฤติกรรม').value,'ออกกำลังกายน้อย');

 const dev=developmentCard({domains:{gross_motor:'normal',fine_motor_intelligence:'normal',receptive_language:'normal',expressive_language:'observation',personal_social:'normal'},result:{actual_age_months:30},name:'เด็กทดสอบ',date:at});
 assert.equal(dev.tone,'refer');assert.ok(dev.sent);
 const codes=['cognition','mobility','nutrition','vision','hearing','depression','urinary','adl','oral'];
 const elder=(o={})=>elderlyCard({results:codes.map(c=>({domain_code:c,status:o[c]?'observation':'normal',checklist:{priority:o[c]||'normal'}})),name:'ผู้สูงอายุทดสอบ',date:at});
 assert.equal(elder().tone,'good');
 const crisis=elder({depression:'red',mobility:'orange'});
 assert.equal(crisis.tone,'urgent');assert.match(crisis.next[0],/1323/);assert.doesNotMatch(crisis.read,/ฆ่าตัวตาย|ซึมเศร้า/);
 assert.equal(elderlyCard({results:[]}).headline,'ยังเหลืออีก 9 ด้าน');

 // Every row and measure has its own picture in the sprite.
 const names=fs.readFileSync(file,'utf8').match(/const ICONS=\[(.*)\]/)[1];
 for(const m of [g,mood,dev,crisis])for(const r of [...m.rows,...m.measures])assert.ok(names.includes(`'${r.icon}'`),r.label);

 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:375,height:812}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const sprite='data:image/webp;base64,'+fs.readFileSync(path.join(root,'result-icons-3d.webp')).toString('base64');
  await page.setContent('<style>*{box-sizing:border-box}body{font-family:system-ui;margin:0}</style><button id="b">x</button>');
  await page.addScriptTag({content:`(()=>{${fs.readFileSync(file,'utf8').replaceAll('export ','').replace(/\.\/result-icons-3d\.webp\?v=[\d.]+/,sprite)}
window.t={showResultCard,resultCardCanvas}})()`});
  const cards={growth:g,offchart:off,ncd:known,mood,peak,normal:ncd({}),dev,elder:elder({vision:'orange',mobility:'orange'}),crisis,mood2q:moodCard({positive:true,sent:true,name:'ผู้รับบริการทดสอบ',date:at})};
  for(const width of [320,375])for(const [name,m] of Object.entries(cards)){
   await page.setViewportSize({width,height:812});
   await page.evaluate(m=>{window.done=0;t.showResultCard(()=>m,{onDone:()=>window.done++,extra:[{label:'แก้ไข / วัดใหม่',onClick(){}}]})},m);
   const bad=await page.evaluate(()=>{const o=document.querySelector('.rc-overlay');return [o.scrollWidth>o.clientWidth&&'page',...[...o.querySelectorAll('b,strong,button,h2,small')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline').map(e=>e.textContent)].filter(Boolean)});
   assert.deepEqual(bad,[],name+width);
   assert.equal(await page.evaluate(()=>document.activeElement.className),'rc-done');
   if(shots&&width===375){const h=await page.evaluate(()=>document.querySelector('.rc-overlay').scrollHeight);await page.setViewportSize({width,height:h});await page.screenshot({path:`${shots}/${name}.png`});}
   await page.click('.rc-done');assert.equal(await page.evaluate(()=>window.done),1);assert.equal(await page.locator('.rc-overlay').count(),0);
  }
  // A card that cannot be drawn still lets the work go on; nothing to share when all is private.
  assert.equal(await page.evaluate(()=>{window.done=0;t.showResultCard(()=>{throw Error('x')},{onDone:()=>window.done++});return window.done}),1);
  await page.evaluate(m=>{t.showResultCard(()=>m)},cards.mood2q);assert.equal(await page.locator('[data-rc-share]').count(),0);await page.click('.rc-done');
  // The shared picture shows neither the name nor mental health.
  const said=await page.evaluate(async([ms,src])=>{const im=new Image();im.src=src;await im.decode();return ms.map(m=>{const seen=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(v,...a){seen.push(v);return f.call(this,v,...a)};const c=t.resultCardCanvas(m,im);CanvasRenderingContext2D.prototype.fillText=f;return {text:seen.join(' '),url:c.toDataURL()}})},[[mood,crisis,g],sprite]);
  for(const s of said)assert.doesNotMatch(s.text,/ทดสอบ|จิต|พูดคุย|1323/);
  if(shots)said.forEach((s,i)=>fs.writeFileSync(`${shots}/image${i}.png`,Buffer.from(s.url.split(',')[1],'base64')));
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}

 const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
 // After saving, the card comes first; the nine elderly domains open only from its button.
 const start=app.indexOf('function returnToHealthWorklist('),fn=app.slice(start,app.indexOf('async function refreshHealthAfterSaveV2022',start));
 for(const [age,opens] of [[52,0],[70,1]]){
  const log=[],card={};
  Function('log','card','person','saved','ncdCard',`let selectedHealthPerson=1,healthPageOffset=9,healthHome=true;const $=()=>({}),window={PHCFiveFeatures190:{openAgeScreening:()=>log.push('elder')}},setTimeout=f=>f(),requestAnimationFrame=()=>log.push('list'),localDate=()=>'2026-12-25',healthSimple=()=>true,resetHealthFilterAfterWork=()=>{},syncHealthTargetButtons=()=>{},showHealthFieldStatus=()=>{},showResultCard=(build,o)=>{log.push('card');card.m=build();card.o=o};${fn};returnToHealthWorklist(saved,person)`)(log,card,{...p,age_years:age,source_pid:1},base,ncdCard);
  assert.deepEqual(log,['card']);assert.equal(card.m.tone,'good');card.o.onDone();assert.deepEqual(log,['card',opens?'elder':'list']);
 }
 const sql=fs.readFileSync(path.join(root,'supabase/migrations/20261225051822_ncd_2q_followup_v284.sql'),'utf8');
 assert.match(sql,/after update of mental_2q_result/);assert.match(sql,/'mental_health','2q','orange'/);
 console.log('result card ok');
})().catch(e=>{console.error(e);process.exit(1)});
