// Phase 1 (A1–A4) on the real page with a made-up server. Run: NODE_PATH=$(npm root -g) node tests/prb-v294/phase1.e2e.cjs
const assert=require('node:assert/strict'),H=require('./harness.cjs');
const text=(p,s)=>p.locator(s).innerText();
const T=[];const test=(n,f)=>T.push([n,f]);
const tap=(p,v)=>p.locator(`#portal-nav [data-portal-view="${v}"]`).click(),nav=(p,v)=>['follow','more'].includes(v)?H.go(p,v):tap(p,v);
const kpi=(p,k)=>p.locator(`[data-kpi="${k}"]`);
const setOff=(c,v)=>c.setOffline(v);
let site;
const seenBar=async p=>(await p.locator('#portal-nav [data-portal-view]:visible .portal-nav-mobile-label').allInnerTexts()).map(t=>t.trim());
test('the known menu bar stays; the two new pages open from the overview page',async()=>{
 const old=['ภาพรวม','ชุมชน','บ้าน','สุขภาพ','ผลงาน'];
 for(const [who,has,not] of [['vhv',['ชุมชน','ผลงาน','นัดหมายและจองบริการ','เชื่อม LINE','เปลี่ยนรหัสผ่าน'],['ทะเบียน อสม.','วิเคราะห์พื้นที่']],['chair',['ภาพรวมสำหรับประธาน'],['วิเคราะห์','คุณภาพข้อมูล']],['officer',['ทะเบียน อสม.','ศูนย์ติดตามงานและความปลอดภัย'],['วิเคราะห์พื้นที่','คุณภาพข้อมูล']]]){
  const p=await site.open(who);assert.deepEqual(await seenBar(p),who==='officer'?['ภาพรวม','ชุมชน','อสม.','บ้าน','สุขภาพ','ผลงาน']:old);
  const lit=()=>p.locator('#portal-nav [data-portal-view=overview]').evaluate(b=>getComputedStyle(b).backgroundColor);const on=await lit();
  await H.go(p,'follow');await p.locator('#prb-follow h2').waitFor();assert.equal(await lit(),on,'the overview button stays lit');
  await H.go(p,'more');const all=await text(p,'#prb-more');for(const t of has)assert.ok(all.includes(t),who+' '+t);for(const t of not)assert.ok(!all.includes(t),who+' must not see '+t);
  await p.locator('[data-more="ผลงาน"]').click();await p.locator('[data-portal-panel=work]').waitFor();assert.match(p.url(),/view=work/);
  await p.context().close();}
 for(const [who,n] of [['vhv',5],['officer',6]]){const d=await site.open(who,{width:1280,height:900});assert.equal(await d.locator('#portal-nav [data-portal-view]:visible').count(),n);await d.locator('[data-go=more]').waitFor();await d.context().close();
  const s=await site.open(who,{width:320});const wide=await s.evaluate(()=>[...document.querySelectorAll('#portal-nav .portal-nav-mobile-label')].filter(e=>e.getClientRects().length).filter(e=>{const r=document.createRange();r.selectNodeContents(e);const a=r.getBoundingClientRect(),b=e.closest('button').getBoundingClientRect();return a.left<b.left-1||a.right>b.right+1;}).length);assert.equal(wide,0,who+' words fit at 320');await s.context().close();}
});
test('the new five-button bar is one switch away',async()=>{const p=await site.open('chair',{newBar:true});assert.deepEqual(await seenBar(p),['หน้าแรก','บ้าน','สุขภาพ','ติดตาม','เพิ่มเติม']);await kpi(p,'urgent').waitFor();assert.equal(await p.locator('[data-go]').count(),0);await tap(p,'more');await p.locator('[data-more="ชุมชน"]').waitFor();await p.context().close();});
test('the way to the other pages is there even when the numbers fail',async()=>{const p=await site.open('vhv',{init:"addEventListener('DOMContentLoaded',()=>{const t=setInterval(()=>{if(window.fakeState){fakeState.delay=60000;clearInterval(t);}},5);})"});await p.locator('[data-go=more]').waitFor();await p.context().close();});
test('home keeps what people know first: dust, booking, picture cards, then the new panel',async()=>{
 for(const width of [390,1280])for(const who of ['vhv','chair']){const p=await site.open(who,{width,server:true});await kpi(p,'urgent').waitFor();await p.locator('#prb-today .icon3d').first().waitFor();await p.locator('#pm25-card').waitFor();
  const box=await p.evaluate(()=>['#pm25-card','#svc-entry','#prb-today section','.prb-home','#stats'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.top,r.bottom];}));for(let i=1;i<box.length;i++)assert.ok(box[i][0]>=box[i-1][1]-1,`${who} ${width}: part ${i} overlaps or is out of order ${JSON.stringify(box)}`);
  assert.equal(await p.locator('.prb-home [data-chair]').count(),who==='chair'?3:0);await p.context().close();}
});
test('the old "check again" button also refreshes the new panel',async()=>{const p=await site.open('vhv');await kpi(p,'urgent').waitFor();const n=()=>p.evaluate(()=>fakeState.log.length);const a=await n();await p.locator('#prb-today .reload').click();await p.waitForTimeout(700);assert.ok(await n()>a);await kpi(p,'urgent').waitFor();await p.context().close();});
test('old addresses open the same pages',async()=>{for(const v of ['overview','communities','houses','health','work']){const p=await site.open('chair',{url:'?view='+v});await p.locator(`#portal-nav [data-portal-view="${v}"].active`).waitFor({state:'attached'});await p.context().close();}});
test('each number equals the list behind it',async()=>{
 for(const server of [false,true])for(const who of ['vhv','chair','chair2']){
  const p=await site.open(who,{server});await kpi(p,'urgent').waitFor();
  for(const k of server?['urgent','overdue','today']:['urgent','today']){
   const n=Number((await kpi(p,k).locator('strong').innerText()).match(/\d+/)?.[0]);await kpi(p,k).click();
   await p.locator('.prb-sheet .prb-task,.prb-sheet .empty').first().waitFor();let more=p.locator('.prb-sheet button:has-text("ดูเพิ่ม")');while(await more.isVisible())await more.click(),await p.waitForTimeout(150);
   assert.equal(await p.locator('.prb-sheet .prb-task').count(),n,`${who} ${k} server=${server}`);await p.locator('[data-prb-close]').click();}
  await p.context().close();}
});
test('missing server part never reads as zero',async()=>{const p=await site.open('vhv');await kpi(p,'overdue').waitFor();assert.match(await kpi(p,'overdue').innerText(),/ยังไม่มีข้อมูล/);const calls=await p.evaluate(()=>fakeState.log.map(x=>x.name||x).filter(x=>/_v294/.test(x)));assert.deepEqual(calls,[]);await p.context().close();});
test('scope switch: only chairs, counts change, whole-community lists are labelled',async()=>{
 for(const [who,n] of [['vhv',0],['officer',0],['chair',2],['chair2',1]]){const p=await site.open(who);await p.waitForTimeout(500);assert.equal(await p.locator('#prb-mode button:visible').count(),n,who);await p.context().close();}
 const p=await site.open('chair');await kpi(p,'today').waitFor();assert.match(await kpi(p,'today').innerText(),/นับทั้งชุมชน/);
 const mine=await kpi(p,'urgent').locator('strong').innerText();await p.locator('#prb-mode button').nth(1).click();await p.locator('.prb-scope b:has-text("ทั้งชุมชน")').waitFor();
 assert.notEqual(await kpi(p,'urgent').locator('strong').innerText(),mine);assert.equal(await p.evaluate(()=>localStorage.getItem('phc.field.scope')),'community');await p.context().close();
});
test('late answer of another scope is dropped',async()=>{const p=await site.open('chair');await kpi(p,'urgent').waitFor();await p.evaluate(()=>{fakeState.delay=500;});await p.locator('#prb-mode button').nth(1).click();await p.waitForTimeout(100);await p.locator('#prb-mode button').nth(0).click();await p.waitForTimeout(2500);assert.match(await text(p,'.prb-home .prb-scope'),/บ้านที่ฉันดูแล/);await p.context().close();});
test('back closes the top page first and keeps the place',async()=>{
 const p=await site.open('vhv');await kpi(p,'urgent').waitFor();await p.locator('#prb-today .icon3d').first().waitFor();await p.locator('#stats :text("แผนที่บ้าน")').first().waitFor();await p.evaluate(()=>scrollTo(0,300));await p.waitForTimeout(150);assert.ok(Math.abs(await p.evaluate(()=>scrollY)-300)<2);
 await nav(p,'houses');await p.locator('[data-portal-panel=houses]').waitFor();await p.waitForTimeout(300);await p.goBack();await p.locator('#portal-nav [data-portal-view=overview].active').waitFor();await p.waitForFunction(()=>Math.abs(scrollY-300)<40&&!/กำลังอ่าน/.test(document.querySelector('#prb-today .updated')?.textContent||'กำลังอ่าน'),null,{timeout:6000}).catch(()=>{});await p.waitForTimeout(600);
 assert.ok(Math.abs(await p.evaluate(()=>scrollY)-300)<40,'scroll '+await p.evaluate(()=>scrollY));
 await kpi(p,'urgent').click();await p.locator('.prb-sheet').waitFor();await p.goBack();await p.waitForTimeout(300);assert.equal(await p.locator('.prb-sheet').count(),0);assert.equal(await p.locator('#portal-nav [data-portal-view=overview].active').count(),1);await p.context().close();
});
test('back asks before dropping a form',async()=>{
 const p=await site.open('vhv');let asked=0,yes=false;p.on('dialog',d=>{asked++;yes?d.accept():d.dismiss();});await nav(p,'health');await p.waitForTimeout(500);
 await p.evaluate(()=>{const f=document.createElement('form');f.className='prb-form';f.innerHTML='<input id="probe" style="position:static">';document.querySelector('[data-portal-panel=health]').prepend(f);});
 await p.locator('#probe').fill('120');await p.goBack();await p.waitForTimeout(300);assert.equal(asked,1);assert.equal(await p.locator('#probe').inputValue(),'120');assert.match(p.url(),/health/);
 await nav(p,'houses');assert.equal(asked,2);assert.equal(await p.locator('#portal-nav [data-portal-view=health].active').count(),1);yes=true;await nav(p,'houses');await p.locator('#portal-nav [data-portal-view=houses].active').waitFor();await p.context().close();
});
test('large text is remembered; nothing overflows at any width',async()=>{
 for(const width of [320,360,390,430,1280])for(const who of ['vhv','chair']){
  const p=await site.open(who,{width});await kpi(p,'urgent').waitFor();
  for(const big of [false,true]){if(big){await nav(p,'overview');await p.locator('.prb-bar [data-prb-text-toggle]').click();await p.reload();await kpi(p,'urgent').waitFor();assert.equal(await p.evaluate(()=>document.documentElement.dataset.prbText),'large');}
   for(const v of ['overview','houses','health','follow','more']){await nav(p,v);await p.waitForTimeout(250);const r=await p.evaluate(()=>({w:document.documentElement.scrollWidth-innerWidth,small:[...document.querySelectorAll('#prb-home button,#prb-follow button,#prb-more button,#prb-bar button,#prb-mode button,#portal-nav button')].filter(b=>b.getClientRects().length&&(b.getBoundingClientRect().height<47.5||b.getBoundingClientRect().width<47.5)).map(b=>b.textContent.trim()),cut:[...document.querySelectorAll('#portal-nav .portal-nav-mobile-label')].filter(b=>b.getClientRects().length&&b.scrollWidth>b.parentElement.clientWidth+1).map(b=>b.textContent)}));
    assert.ok(r.w<=1,`${who} ${width} ${v} big=${big} overflow ${r.w}`);if(width<900){assert.deepEqual(r.small,[],`${width} ${v}`);assert.deepEqual(r.cut,[],`${width} ${v} big=${big}`);}}}
  await p.context().close();}
});
test('contrast of new text is at least 4.5',async()=>{
 const p=await site.open('chair');await kpi(p,'urgent').waitFor();const bad=[];
 for(const v of ['overview','follow','more']){await nav(p,v);await p.waitForTimeout(300);bad.push(...await p.evaluate(()=>{const c=s=>(s.match(/[\d.]+/g)||[]).map(Number),L=([r,g,b])=>{const f=x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
  return [...document.querySelectorAll('#prb-home *,#prb-follow *,#prb-more *,#prb-bar *,#prb-mode *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&e.getClientRects().length).map(e=>{let b=e,g=null;while(b&&!g){const s=getComputedStyle(b);if(s.backgroundImage.includes('gradient'))g=c(s.backgroundImage.match(/rgb[^)]*\)/)[0]);else{const x=c(s.backgroundColor);if(x.length&&(x[3]??1)>.95)g=x;}b=b.parentElement;}const a=L(c(getComputedStyle(e).color)),d=L(g||[255,255,255]);return [e.textContent.slice(0,30),(Math.max(a,d)+.05)/(Math.min(a,d)+.05)];}).filter(x=>x[1]<4.5);}));}
 assert.deepEqual(bad,[]);await p.context().close();
});
test('no network, server error and no rights use different words',async()=>{
 const p=await site.open('vhv');await kpi(p,'urgent').waitFor();await setOff(p.context(),true);await p.locator('#prb-chip:has-text("ไม่มีเน็ต")').waitFor();await setOff(p.context(),false);await p.locator('#prb-chip:has-text("ออนไลน์")').waitFor();
 const t=await p.evaluate(async()=>{const {troubleText}=await import('./prb-core-v294.mjs?v='+document.querySelector('script[src*=prb-shell]').src.split('v=')[1]);return [troubleText({message:'Failed to fetch'}),troubleText({code:'42501',message:'x'}),troubleText({message:'boom'})];});assert.equal(new Set(t).size,3);await p.context().close();
});
test('queue: offline save waits, is sent once, and the chip follows',async()=>{
 const p=await site.open('vhv');await kpi(p,'urgent').waitFor();p.on('dialog',d=>d.accept());await setOff(p.context(),true);
 await p.evaluate(async()=>{const v=document.querySelector('script[src*=prb-shell]').src.split('v=')[1],q=await import('./field-queue-v227.mjs?v='+v),c=await import('./prb-core-v294.mjs?v='+v);const a={p_source_pcucode:'99999',p_source_pid:1,p_sbp:120,p_dbp:80,p_screened_at:new Date().toISOString()};window.r1=await q.saveField(await c.client(),'save_growth_screening_v190',a,(await c.me()).user_id,'').catch(e=>String(e));});
 await p.locator('#prb-chip:has-text("รอส่ง 1")').waitFor();await setOff(p.context(),false);await p.locator('#prb-chip').click();
 const send=p.locator('.prb-queue button:has-text("ส่ง")').first();await send.waitFor();await send.click();await p.waitForTimeout(800);
 assert.doesNotMatch(await text(p,'#prb-chip'),/รอส่ง/);await p.context().close();
});
test('double press on a save sends one request',async()=>{const p=await site.open('vhv');const n=await p.evaluate(()=>{let n=0;const f=document.createElement('form');document.body.append(f);f.addEventListener('submit',e=>{e.preventDefault();n++;});f.requestSubmit();f.requestSubmit();return n;});assert.equal(n,1);await p.context().close();});
test('search finds a house inside the account rights only',async()=>{const p=await site.open('vhv');await p.locator('#prb-bar button:has-text("ค้นหา")').click();await p.locator('#prb-q').fill('10');await p.locator('.prb-search button').click();await p.locator('.prb-sheet .prb-pick').first().waitFor();await p.locator('#prb-q').fill('999');await p.locator('.prb-search button').click();await p.locator('.prb-sheet .empty').waitFor();await p.context().close();});
test('another account never sees the first one’s page',async()=>{const p=await site.open('vhv');await kpi(p,'urgent').waitFor();await p.locator('#logout').click();await p.waitForFunction(()=>document.documentElement.dataset.authView!=='portal');assert.equal(await p.locator('#prb-home > *').count(),0);await p.context().close();});
test('ages, dependent and sick groups stand open on the overview; buttons lead to the people',async()=>{
 for(const who of ['vhv','chair','officer']){const p=await site.open(who,{server:true}),box=p.locator('.care60-people');await box.scrollIntoViewIfNeeded();
  assert.deepEqual(await box.locator('h4').allInnerTexts(),['กลุ่มวัย','กลุ่มพึ่งพิงและพิการ','กลุ่มป่วย']);assert.equal(await p.locator('.care60-people').count(),1);
  await p.waitForFunction(()=>document.querySelector('[data-diagnosed-count=ht_only]').textContent==='3');assert.equal(await box.locator('[data-care60-stage]').count(),5);
  // Large real numbers stay inside their boxes.
  assert.deepEqual(await box.evaluate(b=>{b.querySelectorAll('strong').forEach(e=>e.textContent='23,770');return [...b.querySelectorAll('.care60-group>*')].filter(e=>e.scrollWidth>e.clientWidth||e.querySelector('strong').scrollWidth>e.clientWidth).map(e=>e.innerText);}),[],who);
  await box.locator('[data-care60-special=bedridden]').click();await p.locator('.care60-special-modal h3:has-text("ติดเตียง")').waitFor();await p.locator('[data-care60-special-close]').click();
  await box.locator('[data-care60-stage="ผู้สูงอายุ"]').click();await p.locator('#portal-nav [data-portal-view=health].active').waitFor();assert.equal(await p.locator('#health-stage').inputValue(),'ผู้สูงอายุ');await p.context().close();}
});
test('a number the server did not send is a dash, not zero',async()=>{const p=await site.open('vhv',{server:true});const fs=require('node:fs');
 await p.route(/supabase-js/,r=>r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:fs.readFileSync(__dirname+'/fake-server.mjs','utf8').replace('bedridden_people:1,','').replace('disabled_people:1,','disabled_people:0,')}));
 await p.reload();const n=k=>p.locator(`.care60-people [data-care60-special=${k}] strong`);await n('bedridden').waitFor();assert.equal(await n('bedridden').innerText(),'—');assert.equal(await n('disabled').innerText(),'0');assert.equal(await n('homebound').innerText(),'2');await p.context().close();});
test('a house pressed before its window is ready still opens',async()=>{const p=await site.open('vhv',{server:true});
 const n=await p.evaluate(async()=>{const m=await import('./prb-today-v294.mjs'+(document.querySelector('script[src*="app.js"]')?.src.match(/\?.*/)?.[0]||''));let ready=false,n=0;const stop=e=>{e.stopImmediatePropagation();n++;if(ready)e.detail.handled=true;};window.addEventListener('phc:open-house-detail',stop,true);m.openHouse('x');await new Promise(r=>setTimeout(r,350));ready=true;await new Promise(r=>setTimeout(r,250));const at=n;await new Promise(r=>setTimeout(r,300));return [at>2,n===at];});assert.deepEqual(n,[true,true]);await p.context().close();});
(async()=>{site=await H.start();const [part,parts]=(process.env.PART||'0/1').split('/').map(Number),only=process.argv[2];let bad=0;for(const [i,[n,f]] of T.entries()){if(i%parts!==part)continue;if(only&&!n.includes(only))continue;try{await f();console.log('ok  ',n);}catch(e){bad++;console.log('FAIL',n,'\n     ',String(e.message).split('\n').slice(0,6).join('\n      '));}}
 if(site.errors.length){bad++;console.log('page errors',[...new Set(site.errors)]);}await site.stop();process.exit(bad?1:0);})();
