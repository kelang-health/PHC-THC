const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {chromium}=require('playwright-core');

async function sql(){
 const db=new PGlite();
 try{
 await db.exec(`
 create schema auth; create schema private;
 create role anon; create role authenticated;
 create function auth.uid() returns uuid language sql stable as
 $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.profiles(user_id uuid,active bool,role text);
 create table public.volunteers(source_pid bigint,display_name text,active bool);
 create table public.field_work_items_v200(source_pcucode text,source_pid bigint,display_name text,
  house_no text,moo text,volunteer_pid bigint,community text,task_type text,task_label text,status text,progress_percent int);
 create function private.community_key(t text) returns text language sql immutable as $$select regexp_replace(lower(btrim(coalesce(t,''))),'[[:space:]]+','','g')$$;
 create function private.field_period_start_v200() returns date language sql stable as $$select date '2026-10-01'$$;
 insert into profiles values ('00000000-0000-0000-0000-000000000001',true,'admin'),
 ('00000000-0000-0000-0000-000000000002',true,'staff'),
 ('00000000-0000-0000-0000-000000000003',false,'admin'),
 ('00000000-0000-0000-0000-000000000004',true,'user');
 insert into volunteers values (7,'อสม.จำลอง',true),(8,'ชื่อซ้ำหนึ่ง',true),(8,'ชื่อซ้ำสอง',true),(9,'ไม่ปฏิบัติงาน',false);
 insert into field_work_items_v200 values
 ('A',1,'คนทดสอบ A','10','1',7,'ชุมชนจำลอง ก','ncd','คัดกรอง NCD','due',0),
 ('A',1,'คนทดสอบ A','10','1',7,'ชุมชนจำลอง ก','elderly9','ผู้สูงอายุ','partial',55),
 ('A',1,'คนทดสอบ A','10','1',7,'ชุมชนจำลอง ก','growth','โภชนาการ','complete',100),
 ('B',1,'คนทดสอบ B','20','2',8,'ชุมชนจำลอง ข','ncd','คัดกรอง NCD','due',0),
 ('A',2,'คนทดสอบ C',null,null,null,'','growth','โภชนาการ','due',0),
 ('A',3,'คนทดสอบ D','30','2',9,'ชุมชนจำลอง ข','ncd','คัดกรอง NCD','due',0);
 insert into field_work_items_v200 select 'A',i,'จำลอง '||i,i::text,'1',7,'ชุมชนจำลอง ก','ncd','คัดกรอง NCD','due',0
 from generate_series(100,131) i;
 `);
 await db.exec(fs.readFileSync('supabase/migrations/20261214062757_admin_pending_field_report_v230.sql','utf8'));
 const setUser=(n)=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[n?'00000000-0000-0000-0000-00000000000'+n:'']);
 const run=async(...args)=>(await db.query('select public.admin_pending_field_report_v230($1,$2,$3,$4,$5) as result',args)).rows[0].result;
 await db.exec('set role anon');await assert.rejects(()=>run('','','','',0),/permission denied/);
 await db.exec('set role authenticated');
 for(const n of [0,2,3,4]){await setUser(n);await assert.rejects(()=>run('','','','',0),/ADMIN_REQUIRED/);}
 await setUser(1);
 await assert.rejects(()=>run('complete','','','',0),/INVALID_FILTER/);
 await assert.rejects(()=>run('','','','',-1),/INVALID_FILTER/);
 const a=await run('','','','',0),b=await run('','','','',1);
 assert.equal(a.period_start,'2026-10-01');assert.equal(a.rows.length,30);assert.equal(b.rows.length,6);
 assert.equal(a.total,36);assert.equal(a.task_total,37);
 assert.equal(new Set([...a.rows,...b.rows].map(r=>r.name)).size,36);
 assert(!JSON.stringify(a).includes('source_pid'));
 const c=await run('partial','elderly9','c:ชุมชนจำลองก','คนทดสอบ A',0);
 assert.equal(c.total,1);assert.equal(c.rows[0].volunteer,'อสม.จำลอง');assert.equal(c.rows[0].tasks[0].progress,55);
 assert.equal((await run('due','','c:ชุมชนจำลองข','',0)).rows[0].assignment,'check_registry');
 assert.equal((await run('due','','c:','',0)).rows[0].assignment,'unassigned');
 await db.exec("reset role; update field_work_items_v200 set status='complete' where source_pcucode='A' and source_pid=1 and task_type='elderly9'; set role authenticated");
 assert.equal((await run('partial','elderly9','','',0)).total,0);
 console.log('PASS PostgreSQL: admin/denied roles, invalid filters, grouping, statuses, pagination, assignment, completed removal');
 }finally{await db.close();}
}

async function ui(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://fixture.test/**',r=>{
  const file=new URL(r.request().url()).pathname.slice(1);
  if(!file)return r.fulfill({contentType:'text/html',body:'<html data-auth-view="portal"><section><div id="host"><div class="field200"></div></div></section></html>'});
  const body=file.startsWith('shared-runtime')?'export const getSharedProfile=async()=>({role:"admin",active:true}),isPortalViewActive=()=>true;':fs.readFileSync(file,'utf8');
  return r.fulfill({contentType:'text/javascript',body});
 });
 await p.goto('https://fixture.test/');
 await p.evaluate(async()=>{
  const {install}=await import('/admin-followup-v225.mjs');
  install(document.querySelector('#host'),{auth:{onAuthStateChange:cb=>window.authChange=cb},rpc:async(name,args)=>{
   window.calls=(window.calls||[]).concat([[name,args]]);
   if(name!=='admin_pending_field_report_v230')return {data:{total:0}};
   return {data:{total:31,task_total:32,communities:[{key:'c:a',label:'ชุมชน ก'},{key:'c:b',label:'ชุมชน ข'}],
    rows:[{community_key:'c:a',community:'ชุมชน ก',name:'<i>ตัวอย่าง</i>',house:'14',moo:'2',
     volunteer:'ผู้รับผิดชอบทดสอบ',tasks:[{type:'elderly9',status:'partial',progress:55}]}]}};
  }});
 });
 await p.click('.prb-follow>summary');
 assert.equal(await p.evaluate(()=>window.calls?.length||0),0);
 await p.click('form button');
 await p.waitForSelector('.results article');
 assert.equal(await p.evaluate(()=>calls[0][0]),'admin_pending_field_report_v230');
 assert.equal(await p.locator('.results i').count(),0);
 assert.match(await p.locator('.results').innerText(),/ชุมชน ก[\s\S]*บ้านเลขที่ 14[\s\S]*ผู้รับผิดชอบทดสอบ[\s\S]*55%/);
 assert.equal(await p.locator('.downloads').isVisible(),false);
 assert.equal(await p.locator('[name=start]').isVisible(),false);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.locator('.extra summary').click();
 await p.selectOption('[name=community]','c:a');
 await p.selectOption('[name=task]','elderly9');
 await p.selectOption('[name=filter]','partial');
 await p.click('form button');await p.waitForSelector('.results article');
 await p.click('.pager button:last-child');await p.waitForSelector('.results article');
 assert.deepEqual(await p.evaluate(()=>calls.at(-1)[1]),{p_filter:'partial',p_task:'elderly9',p_community:'c:a',p_search:'',p_page:1});
 await p.setViewportSize({width:1366,height:850});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const [kind,rpc] of [['growth','admin_followup_report_v227'],['tracking','admin_ncd_report_v229']]){
  await p.selectOption('[name=kind]',kind);await p.click('form button');
  await p.waitForFunction(n=>window.calls.at(-1)[0]===n,rpc);
 }
 await p.evaluate(()=>authChange('SIGNED_OUT'));assert.equal(await p.locator('.prb-follow').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS Chrome: layout 390/1366, existing reports, filters, pagination, escaped rows, no export, logout');
 }finally{await browser.close();}
}

(async()=>{await sql();await ui();})().catch(e=>{console.error(e);process.exitCode=1;});
