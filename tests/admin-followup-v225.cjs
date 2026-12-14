const {chromium}=require('playwright-core'),assert=require('node:assert'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const role of ['staff','admin']){
 const p=await browser.newPage({viewport:{width:390,height:844}});
 await p.route('https://fixture.test/**',r=>{
 const file=new URL(r.request().url()).pathname.slice(1);
 if(!file)return r.fulfill({contentType:'text/html',body:'<html data-auth-view="portal"><section data-portal-panel="work"><div id="host"><div class="field200"></div></div></section></html>'});
 const body=file.startsWith('shared-runtime')?'export const getSharedProfile=async()=>({role:"'+role+'",active:true}),isPortalViewActive=()=>true;':fs.readFileSync(file,'utf8');
 return r.fulfill({contentType:'text/javascript',body});
 });
 await p.goto('https://fixture.test/');
 await p.evaluate(async()=>{
 const {install,quarter}=await import('/admin-followup-v225.mjs');
 if(quarter('2027-01-01')!=='2027-01-01'||quarter('2026-12-31')!=='2026-10-01')throw Error('quarter');
 install(document.querySelector('#host'),{auth:{onAuthStateChange:cb=>window.authChange=cb},rpc:async(name,args)=>{
 window.rpcName=name;window.params=args;if(args.p_export)window.bulk=(window.bulk||0)+1;
 return {data:{revision:'fixed',communities:['ชุมชน ก'],total:31,rows:Array.from({length:args.p_export?31:args.p_page?1:30},(_,i)=>({name:'<i>คนทดสอบ</i>',pid:args.p_page*30+i+1,findings:[['2026-12-01','monitor','ทดสอบ']]}))}};
 }});
 });
 if(role==='staff'){assert.equal(await p.locator('details').count(),0);continue;}
 await p.click('.prb-follow>summary');
 for(const k of ['external','tracking']){
  await p.selectOption('[name=kind]',k);
  assert.equal(await p.isDisabled('[name=start]'),k==='tracking');
  await p.selectOption('[name=filter]','dtx');
  await p.click('form button');
  await p.waitForSelector('article',{timeout:3000});
  assert.deepEqual(await p.evaluate(()=>[window.rpcName,window.params.p_kind,window.params.p_filter]),['admin_ncd_report_v229',k,'dtx']);
 }
 await p.selectOption('[name=kind]','growth');
 await p.selectOption('[name=filter]','monitor');await p.click('form button');
 await p.waitForSelector('article',{timeout:3000});
 assert.equal(await p.locator('article i').count(),0);
 assert.equal(await p.evaluate(()=>params.p_filter),'monitor');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 p.on('pageerror',e=>console.log(e.message));
 p.on('requestfailed',r=>console.log(r.url(),r.failure()));
 await p.click('.downloads summary');
 for(const fmt of ['Excel','PDF']){
 const [download]=await Promise.all([p.waitForEvent('download',{timeout:25000}),p.getByText('ส่งออก '+fmt,{exact:true}).click()]);
 assert.match(download.suggestedFilename(),/\.(xlsx|pdf)$/);
 }
 assert.equal(await p.evaluate(()=>window.bulk),1);
 await p.click('footer button:last-child');assert.equal(await p.evaluate(()=>params.p_page),1);
 await p.evaluate(()=>authChange('SIGNED_OUT'));assert.equal(await p.locator('details').count(),0);
 }
 console.log('PASS');
 }finally{await browser.close();}
})();
