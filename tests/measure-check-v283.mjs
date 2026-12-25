import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {childMeasureWarnings as check,adultBodyWarnings as adult} from '../measure-check-v283.mjs';
const at=(ageMonths,weight,height,previous)=>check({ageMonths,weight,height,previous,now:Date.parse('2026-12-25')});
// Ordinary children pass without a question.
for(const [m,w,h] of [[0,3.2,50],[1,4.2,49],[6,7.5,65],[12,8.5,70],[12,10,76],[24,12,85],[36,14,95],[48,16,102],[61,18,109],[84,22,120],[120,32,138],[168,48,158]])assert.deepEqual(at(m,w,h),[],m+' '+w+' '+h);
// Typing mistakes are asked about.
for(const [m,w,h] of [[12,30,75],[12,17,75],[1,6,68.7],[19,94,98],[25,12,60],[36,18,75],[40,17,125],[47,15.8,135],[35,22,96],[54,23,121],[12,10,750],[60,1.8,110]])assert(at(m,w,h).length>0,m+' '+w+' '+h);
assert.match(at(12,30,75)[0],/น้ำหนัก 30 กก\. มากเกินไปสำหรับเด็กอายุ 1 ปี/);
assert.match(at(146,165,63)[0],/สลับช่อง/);
assert.match(at(24,85,12)[0],/สลับช่อง/);
// Compared with the last measurement.
const last={weight_kg:14,height_cm:95,screened_at:'2026-10-05'};
assert.deepEqual(at(36,14.5,96,last),[]);
assert.match(at(36,14,90,last)[0],/ส่วนสูงลดลง/);
assert.match(at(36,11,95,last)[0],/น้ำหนักลดลง/);
assert.deepEqual(at(36,14.5,96,{weight_kg:null,height_cm:null,screened_at:null}),[]);
// Without an age, only weight against height is checked.
assert.deepEqual(at(undefined,14,95),[]);assert.equal(at(undefined,40,95).length,1);
assert.deepEqual(adult({weight_kg:56,height_cm:155,waist_cm:84},{height_cm:155}),[]);
assert(adult({weight_kg:156,height_cm:155,waist_cm:84},{}).length>0);
console.log('PASS: limits, swapped boxes, last measurement, adult body values');

const strip=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/^import[^\n]*\n/gm,'').replaceAll('export ','');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
try{
 const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
 await p.setContent('<meta name="phc-release" content="2.0.283">');
 await p.addScriptTag({content:`(()=>{const simpleRole=()=>false,plain=x=>x,plainDom=()=>{},needsDevelopment=async()=>true,invalidateShared=()=>{};
  const writes=[],saveField=async(c,n,a)=>{writes.push(a);return {data:{ok:true}}};
  ${strip('measure-check-v283.mjs')}
  ${strip('phc-five-features-v190.mjs')}
  supabase={from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{enabled:true}})};return q},async rpc(name){
   if(name==='screening_plan_for_person_v2023')return {data:{source_pcucode:'T',source_pid:1,route:'school_6_14',age_years:1,age_months:12}};
   if(name==='growth_timeline_v204')return {data:[]};
   return {data:{session_id:'s'}}}};
  injectStyle();window.t={writes,open:()=>openAgeScreening('T',1,'เด็กทดสอบ')}})()`});
 await p.evaluate(()=>t.open());
 const w=p.locator('[data-growth-weight]'),h=p.locator('[data-growth-height]'),save=p.locator('[data-growth-save]'),ask=p.locator('[data-growth-check]');
 const count=()=>p.evaluate(()=>t.writes.length);
 await w.fill('30');await h.fill('75');await save.click();
 await ask.waitFor();assert.equal(await count(),0,'asked first, not saved');
 if(process.env.SHOT)await p.screenshot({path:process.env.SHOT});
 await save.click();assert.equal(await count(),0,'pressing save again is not a confirmation');
 await p.locator('[data-growth-edit]').click();assert.equal(await ask.isVisible(),false);
 await w.fill('10');await save.click();await p.waitForFunction(()=>t.writes.length===1);
 await p.waitForFunction(()=>!document.querySelector('[data-growth-save]').disabled);
 await w.fill('30');await save.click();await ask.waitFor();
 await p.locator('[data-growth-confirm]').click();await p.waitForFunction(()=>t.writes.length===2);
 assert.deepEqual(await p.evaluate(()=>t.writes[1]),{p_session_id:'s',p_weight_kg:30,p_height_cm:75});
 await p.waitForFunction(()=>!document.querySelector('[data-growth-save]').disabled);
 await save.click();assert.equal(await count(),2,'a confirmation is used once');
 assert.equal(await ask.isVisible(),true);
 console.log('PASS: asks first, edit, confirm once');
 // Every box that takes only a number opens the number keypad.
 const files=fs.readdirSync(new URL('..',import.meta.url)).filter(f=>/\.(mjs|js)$/.test(f)||f==='index.html');
 for(const f of files)for(const [tag] of fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').matchAll(/<input\b[^>`]*type="number"[^>`]*/g))
  assert.match(tag,/inputmode="(numeric|decimal)"/,f+': '+tag);
 console.log('PASS: number boxes open the number keypad');
}finally{await b.close();}
