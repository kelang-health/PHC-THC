// Serves the real site from disk and answers every server call from fake-server.mjs. Nothing leaves this machine.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const types={'.mjs':'text/javascript','.js':'text/javascript','.webp':'image/webp','.css':'text/css','.html':'text/html; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const fake=fs.readFileSync(path.join(__dirname,'fake-server.mjs'),'utf8'),leaflet=path.resolve(__dirname,'../../vendor/leaflet-1.9.4/leaflet.');
exports.start=async({root=process.env.PRB_ROOT||path.resolve(__dirname,'../..'),base='/PHC-THC/'}={})=>{
 const server=http.createServer((q,r)=>{const p=new URL(q.url,'http://x').pathname;if(!p.startsWith(base)){r.writeHead(404);return r.end();}
  const f=path.join(root,p.slice(base.length)||'index.html');if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.setHeader('Content-Type',types[path.extname(f)]||'text/plain');r.end(fs.readFileSync(f));});
 await new Promise(d=>server.listen(0,'127.0.0.1',d));
 const home=`http://127.0.0.1:${server.address().port}${base}`,browser=await chromium.launch(),errors=[];
 return {home,browser,errors,
  // who: vhv | chair | chair2 | officer | blocked | null. server: answer the proposed v294 functions too. map: the new work map, which is off for now. newBar: the five new buttons, also off. noMap: the map library cannot be fetched.
  async open(who,{width=390,height=844,url='',server=false,off=false,map=false,newBar=false,noMap=false,appts=false,people=false,frail=false,context:opts={},init}={}){
   const context=await browser.newContext({viewport:{width,height},locale:'th-TH',timezoneId:'Asia/Bangkok',hasTouch:width<700,...opts});
   await context.route(u=>!u.href.startsWith(home),r=>/supabase-js/.test(r.request().url())?r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:fake})
    :/leaflet@1\.9\.4\/dist\/leaflet\.js/.test(r.request().url())?noMap?r.abort():r.fulfill({contentType:'text/javascript',body:fs.readFileSync(leaflet+'js','utf8')})
    :/leaflet\.css/.test(r.request().url())?r.fulfill({contentType:'text/css',body:fs.readFileSync(leaflet+'css','utf8')}):r.abort());
   if(noMap)await context.route(/vendor\/leaflet/,r=>r.abort());
   await context.route(u=>/prb-flags-v294\.mjs/.test(u.href),async r=>{let t=fs.readFileSync(path.join(root,'prb-flags-v294.mjs'),'utf8');t=t.replace(/serverReady:(true|false)/,'serverReady:'+!!server);if(map)t=t.replace('fieldMap:false','fieldMap:true');t=t.replace(/people:(true|false)/,'people:'+!!people);if(appts)t=t.replace('appts:false','appts:true');t=t.replace(/frail:(true|false)/,'frail:'+!!frail);if(newBar)t=t.replace('newBar:false','newBar:true');if(off)t=t.replace(/(phase\d):true/g,(m,k)=>off===true||off.includes(k)?k+':false':m);return r.fulfill({contentType:'text/javascript',body:t});});
   await context.addInitScript(id=>{if(sessionStorage.fixture)return;sessionStorage.fixture='1';if(id)localStorage.setItem('sb-test-auth-token',id);},who);
   if(init)await context.addInitScript(init);
   const page=await context.newPage();page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(`${who} ${width}: ${e.message}`));
   await page.goto(home+url);if(who&&who!=='blocked')await page.locator('#portal').waitFor();
   return page;},
  async stop(){await browser.close();server.close();}};
};

// "follow" and "more" open the way a person opens them: the overview button of the bar, then the button on that page.
exports.go=async(p,view)=>{const home=p.locator('#portal-nav [data-portal-view=overview]');if(!await home.evaluate(b=>b.classList.contains('active')))await home.click();await p.locator(`#prb-home [data-go=${view}]`).click();await p.locator(`#portal-nav [data-portal-view=${view}].active`).waitFor({state:'attached'});};
