// The real page with a made-up server: an admin signs out and a community leader signs in on the same device.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..');
const types={'.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.css':'text/css','.html':'text/html; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const fake=`const KEY='sb-test-auth-token',people={admin:{role:'admin',community:null},leader:{role:'staff',community:'ชุมชนหนึ่ง'}};
const subs=[],read=()=>{const id=localStorage.getItem(KEY);return id?{user:{id,email:id+'@x.test'},access_token:'t',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600}:null;},emit=e=>subs.forEach(f=>f(e,read()));
const rows=who=>who==='admin'?[['SECRET ชุมชนสอง','ชุมชนสอง'],['คนหนึ่ง','ชุมชนหนึ่ง']]:[['คนหนึ่ง','ชุมชนหนึ่ง']];
const answer=n=>n==='report_snapshot_v2033'?{period_start:'2026-10-01',scope_label:'x',tasks:[],communities:[],volunteers:rows(read()?.user.id).map(([display_name,community],i)=>({volunteer_pid:i+1,display_name,community,target:10,complete:5,partial:0,due:5}))}:n==='field_volunteer_tasks_v289'?{counted_at:'2026-12-26T01:00:00Z',rows:rows(read()?.user.id).map((r,i)=>[i+1,'ncd',10,5,0])}:[];
const query=table=>{let one=false;const q=new Proxy(function(){},{get:(_,k)=>k==='then'?(ok,no)=>Promise.resolve(table==='profiles'&&one?{data:{user_id:read()?.user.id,display_name:'ทดสอบ',volunteer_pid:1,active:true,must_change_password:false,...people[read()?.user.id]},error:null}:{data:one?null:[],error:null,count:0}).then(ok,no):()=>{if(/single/i.test(String(k)))one=true;return q;}});return q;};
export const createClient=()=>window.fakeClient=({auth:{getSession:async()=>({data:{session:read()},error:null}),getUser:async()=>({data:{user:read()?.user||null},error:null}),refreshSession:async()=>({data:{session:read()},error:null}),
 onAuthStateChange:f=>{subs.push(f);setTimeout(()=>f('INITIAL_SESSION',read()),0);return {data:{subscription:{unsubscribe(){}}}};},
 signOut:async()=>{if(window.signOutFails)return {error:{message:'offline'}};localStorage.removeItem(KEY);emit('SIGNED_OUT');return {error:null};}},
 rpc:async n=>({data:answer(n),error:null}),from:query,channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){},functions:{invoke:async()=>({data:null,error:null})},login:id=>{localStorage.setItem(KEY,id);emit('SIGNED_IN');}});`;
const server=http.createServer((q,r)=>{const f=path.join(root,new URL(q.url,'http://x').pathname.slice(1)||'index.html');if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.setHeader('Content-Type',types[path.extname(f)]||'text/plain');r.end(fs.readFileSync(f));});
(async()=>{
 await new Promise(d=>server.listen(0,'127.0.0.1',d));const home=`http://127.0.0.1:${server.address().port}/`;
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.route(u=>!u.href.startsWith(home),r=>r.request().url().includes('supabase-js')?r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:fake}):r.abort());
  const page=await context.newPage();page.setDefaultTimeout(9000);let loads=0;page.on('load',()=>loads++);
  await page.goto(home);await page.evaluate(()=>localStorage.setItem('sb-test-auth-token','admin'));await page.reload();
  // On a phone the Work page now opens from "more".
  const work=async()=>{await page.locator('#portal-nav [data-portal-view=more]').click();await page.locator('[data-more="ผลงาน"]').click();await page.locator('[data-vp-body] [data-volunteer]').first().waitFor();};
  const text=()=>page.evaluate(()=>document.documentElement.innerHTML.includes('SECRET')),admin=()=>page.locator('.member-2215-admin-button').count();
  const signIn=async id=>{await page.locator('#login-card').waitFor();await page.waitForFunction(()=>window.fakeClient);await page.evaluate(id=>window.fakeClient.login(id),id);await page.locator('#portal').waitFor();};
  await page.locator('#portal').waitFor();await work();await page.locator('.member-2215-admin-button').first().waitFor();assert.equal(await text(),true);
  await page.locator('#portal-nav [data-portal-view=overview]').click();await work();await page.waitForTimeout(300);assert.equal(await admin(),1,'not added again on every visit');
  // Sign out: the page loads again and holds nothing of the admin.
  let before=loads;await page.locator('#logout').click();await page.waitForFunction(()=>performance.now()<8000&&!document.documentElement.innerHTML.includes('SECRET'));await page.locator('#login-card').waitFor();
  await page.waitForTimeout(600);assert.equal(loads,before+1,'one reload, no loop');assert.equal(await text(),false);
  await signIn('leader');assert.equal(loads,before+1,'a first sign-in needs no reload');await work();await page.waitForTimeout(300);assert.equal(await text(),false);assert.equal(await admin(),0);
  // Another account arriving in a used page starts a new page instead.
  before=loads;await page.evaluate(()=>window.fakeClient.login('admin'));await page.waitForTimeout(1200);assert.equal(loads,before+1);await page.locator('#portal').waitFor();
  // The server cannot be reached: the saved login still goes.
  before=loads;await page.evaluate(()=>window.signOutFails=true);await page.locator('#logout').click();await page.waitForTimeout(1200);
  assert.equal(loads,before+1);await page.locator('#login-card').waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('sb-test-auth-token')),null);
  console.log('PASS account switch: nothing left, one reload, no loop, failed sign-out');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
