const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const strip=f=>read(f).replace(/^import[^\n]*\n/gm,'').replaceAll('export ','');
const old=read('supabase/migrations/20261221082225_child_field_quarter_v240.sql');
const next=read('supabase/migrations/20261221090632_child_care_counts_v241.sql');
const full={gross_motor:'normal',fine_motor_intelligence:'normal',receptive_language:'normal',expressive_language:'observation',personal_social:'normal'};
const uid=n=>`10000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const clock=(code,t)=>code.replaceAll('now()',`timestamptz '${t}'`).replaceAll('create function','create or replace function');

async function sql(){
 const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
 const db=new PGlite();
 try{
  await db.exec(`
    create role anon; create role authenticated; create schema auth;create schema private;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('fixture.uid',true),'')::uuid
    $$;
    create function private.community_key(text) returns text language sql immutable as $$
      select lower(btrim($1))
    $$;
    create table public.profiles(user_id uuid,role text,active boolean,community text,volunteer_pid bigint);
    create table public.volunteers(source_pid bigint,active boolean);
    create table public.health_persons(source_pcucode text,source_pid bigint,birth_date date,
     growth_previous_on date,growth_previous_weight_kg numeric,growth_previous_height_cm numeric);
    create table public.health_growth_screenings(id int,source_pcucode text,source_pid bigint,session_id int,screened_at timestamptz,weight_kg numeric,height_cm numeric);
    create table public.screening_sessions(id int,route text,screening_date date);
    create table public.child_development_screenings(id int,source_pcucode text,source_pid bigint,screened_at timestamptz,created_at timestamptz,domains jsonb);
    create table public.fixture_items(source_pcucode text,source_pid bigint,display_name text,community text,house_no text,task_type text,task_label text,status text,priority text,volunteer_pid bigint,birth_date date);
    create view public.field_work_items_v200 as select *,4 age_years,''::text hcode,''::text moo,0 progress_percent,
      null::timestamptz last_activity_at,null::timestamptz completed_at from public.fixture_items;
    create function public.field_work_list_v2033(p_scope text,p_owner_pid bigint,p_task_type text,p_community text,p_limit integer,p_offset integer)
      returns setof public.fixture_items language sql stable as $$ select * from public.fixture_items limit 0 $$;
    insert into profiles values
      ('${uid(1)}','user',true,' A ',11),('${uid(2)}','user',true,'B',12),
      ('${uid(3)}','staff',true,'a',13),('${uid(4)}','user',false,'A',11),
      ('${uid(5)}','admin',true,'-',0),('${uid(6)}','user',true,'A',14);
    insert into volunteers values(11,true),(12,true),(13,true),(14,true);
    insert into health_persons values ('T1',1,'2021-10-15','2026-11-16',14,107),
      ('T1',2,'2021-10-23','2026-11-16',14,107),
      ('T1',3,'2021-11-01',null,null,null),
      ('T1',4,'2021-12-24','2026-11-16',14,107);
    insert into health_persons
      select 'T2',i,'2021-10-15',null,null,null from generate_series(1,125) i;
    insert into fixture_items
      select p.source_pcucode,p.source_pid,'fixture',case when p.source_pcucode='T2' then 'B' else 'A' end,
        'home',t.task_type,case when t.task_type='growth' then 'น้ำหนัก/ส่วนสูง' else 'พัฒนาการเด็ก' end,
        'due','yellow',case when p.source_pcucode='T2' then 12 when p.source_pid<=2 then 11 else 13 end,p.birth_date
      from health_persons p cross join unnest(array['growth','child_development']) t(task_type);
    insert into child_development_screenings values
      (1,'T1',1,'2026-12-20 12:00+07','2026-12-20 12:00+07','${JSON.stringify(full)}'),
      (2,'T1',2,'2026-11-22 12:00+07','2026-11-22 12:00+07','${JSON.stringify(full)}'),
      (3,'T1',3,'2026-12-21 12:00+07','2026-12-21 12:00+07','{"gross_motor":"normal"}');
  `);
  await db.exec(old); // exact historical DDL, not merely a stub for the child API
  await db.exec(next); // exact proposed migration
  await db.exec(clock(next,'2026-12-21 06:00:00+00'));
  await db.exec(read('supabase/migrations/20261221134036_child_report_v243.sql'));
  const report=(args='')=>call('select * from public.field_work_list_v243('+args+')');
  const summary=async(scope='self',owner='null')=>(await call("select child_report_summary_v243('"+scope+"',"+owner+") s"))[0].s;
  const call=async q=>(await db.query(q)).rows;
  const cnt=async (scope='self',owner='null')=>(await call(`select public.child_field_counts_v241('${scope}',${owner}) as s`))[0].s;
  const page=(task,more='')=>call(`select * from public.child_field_work_list_v240(p_task_type=>'${task}'${more})`);
  const become=async n=>db.exec(`select set_config('fixture.uid','${uid(n)}',false)`);
  const due=rows=>rows.filter(r=>['due','partial'].includes(r.status)).length;
  await db.exec('set role anon');
  await assert.rejects(cnt(),/permission denied/);
  await assert.rejects(report(),/permission denied/);
  await assert.rejects(summary(),/permission denied/);
  await db.exec('reset role; set role authenticated');
  await assert.rejects(cnt(),/AUTH_REQUIRED/);
  await assert.rejects(report(),/AUTH_REQUIRED/);
  await assert.rejects(summary(),/AUTH_REQUIRED/);
  await become(4);
  await assert.rejects(cnt(),/PROFILE_NOT_ACTIVE/);
  await assert.rejects(report(),/PROFILE_NOT_ACTIVE/);
  await assert.rejects(summary(),/PROFILE_NOT_ACTIVE/);
  await become(1);
  assert.equal((await report("'all','','complete',12")).length,0);
  assert.equal((await report("'all','','complete'")).length,4);
  assert.equal((await report("'all','','complete_late'")).length,1);
  assert.deepEqual(await cnt('all',12),{growth_due:0,development_due:0});
  assert.deepEqual((await page('child_development')).map(x=>x.status),['complete_late','complete']);
  assert((await page('growth')).every(x=>x.growth_source==='JHCIS'));
  assert.deepEqual(await cnt(),{growth_due:due(await page('growth')),development_due:due(await page('child_development'))});
  await become(2);
  assert.deepEqual(await cnt(),{growth_due:125,development_due:125});
  assert.equal((await page('growth',',p_limit=>100')).length,100);
  assert.equal((await page('growth',',p_limit=>100,p_offset=>100')).length,25);
  const firstDevelopment=await page('child_development',',p_limit=>100');
  assert.equal(due(firstDevelopment)+due(await page('child_development',',p_limit=>100,p_offset=>100')),125);
  assert(firstDevelopment.every(row=>row.status==='due'&&row.task_label.includes('ยังติดตามได้ถึง 31/12')));
  await become(3);
  assert.deepEqual(await cnt(),{growth_due:1,development_due:1});
  assert.deepEqual(await cnt('community'),{growth_due:1,development_due:1});
  assert.deepEqual(await cnt('volunteer',11),{growth_due:0,development_due:0});
  await assert.rejects(report("p_scope=>'volunteer',p_owner_pid=>12"),/VOLUNTEER_SCOPE_NOT_ALLOWED/);
  await assert.rejects(summary('volunteer',12),/VOLUNTEER_SCOPE_NOT_ALLOWED/);
  assert.equal((await report("'community','','pending',null,'B'")).length,0);
  assert.equal((await report("'volunteer','','complete',null,'A','all',11")).length,4);
  await assert.rejects(cnt('volunteer',12),/VOLUNTEER_SCOPE_NOT_ALLOWED/);
  const latePending=await page('child_development',",p_scope=>'community'");
  assert.equal(latePending.find(x=>Number(x.source_pid)===3)?.status,'partial');
  assert.match(latePending.find(x=>Number(x.source_pid)===3)?.task_label||'',/31\/12/);
  assert.equal(latePending.some(x=>Number(x.source_pid)===4),false);
  await become(5);
  for(const t of await summary()){
    for(const [status,total] of Object.entries({complete:t.complete,partial:t.partial,due:t.due,pending:t.partial+t.due,'':t.target})){
      const ids=[];
      for(let offset=0;offset<=total;offset+=50){
        const rows=await report("'all','"+t.task_type+"','"+status+"',null,'','all',null,50,"+offset);
        assert.equal(rows.length,Math.min(50,total-offset));
        ids.push(...rows.map(r=>r.source_pcucode+':'+r.source_pid));
      }
      assert.equal(new Set(ids).size,total);
    }
    assert.equal(t.partial+t.due,126);
    console.log('PASS v243',t);
  }
  assert.equal((await report("'all','','pending',12,'B','assigned',null,50,225")).length,25);
  assert.deepEqual(await cnt(),{growth_due:126,development_due:126});
  await become(6);
  assert.deepEqual(await cnt(),{growth_due:0,development_due:0});
  await db.exec('reset role');
  await db.exec(clock(next,'2026-12-31 16:59:59+00'));
  await db.exec('set role authenticated'); await become(3);
  assert.deepEqual(await cnt(),{growth_due:1,development_due:2});
  await db.exec('reset role');
  await db.exec(clock(next,'2026-12-31 17:00:00+00'));
  await db.exec('set role authenticated'); await become(3);
  assert.deepEqual(await cnt(),{growth_due:2,development_due:0});
  assert.equal((await page('child_development')).length,0);
  console.log('PASS exact migration install, scope/ACL, confirmed 0/0, JHCIS, late/partial/future, 125 targets and Bangkok rollover');
 }finally{await db.close();}
}

async function browser(){
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  for(const width of [1440,390]){
   const p=await b.newPage({viewport:{width,height:850}});
   await p.route('https://fixture.test/',route=>route.fulfill({contentType:'text/html',body:'<meta name="phc-release" content="2.0.241"><main data-portal-panel="overview"><div id="stats"></div></main>'}));
   await p.goto('https://fixture.test/');
   await p.addScriptTag({content:`(() => {
    ${strip('child-list-v239.mjs')}
    ${strip('care-dashboard-v1860.mjs')}
    ${strip('field-queue-v227.mjs')}
    let mode='initial', hits=0, snapshotCalls=0, finish, writes=0;
    const current={active:true,role:'user',user_id:'fixture-uid'};
    const invalidateShared=()=>{};
    const transport={auth:{getSession:async()=>({data:{session:{user:{id:current.user_id}}}})},async rpc(name,a){
      if(name==='report_snapshot_care_v2195')return {data:{scope_label:'fixture',ncd_due:1,followup_open:0}};
      if(name==='report_snapshot_v2033'){snapshotCalls++;return {data:{tasks:[{task_type:'growth',due:1},{task_type:'child_development',due:1}]}}}
      if(name==='care_diagnosed_counts')return {data:{ht_only:0,dm_only:0,both:0}};
      if(name==='child_report_summary_v243'){
       if(a.p_scope!=='self'||a.p_owner_pid!==null)throw Error('scope mismatch');
       hits++;
       if(mode==='failed')return {error:new Error('fixture failure')};
       if(mode==='missing')return {data:{growth_due:0}};
       if(mode==='delayed')return new Promise(resolve=>{finish=()=>resolve({data:{growth_due:1,development_due:1}})});
       if(mode==='empty')return {data:[]};
       const pending=mode==='pending';
       return {data:[
        {task_type:'growth',target:pending?127:2,complete:2,partial:0,due:pending?125:0,late:0},
        {task_type:'child_development',target:pending?4:2,complete:2,partial:pending?1:0,due:pending?1:0,late:1}
       ]};
      }
      if(name==='child_field_work_list_v240'){
       if(a.p_scope!=='self'||a.p_owner_pid!==null)throw Error('detail scope mismatch');
       const dev=a.p_task_type==='child_development';
       return {data:[1,2].map(id=>({source_pcucode:'T1',source_pid:id,display_name:'fixture '+id,community:'test',house_no:'A',task_type:a.p_task_type,
         task_label:'fixture',status:dev&&id===1?'complete_late':'complete',growth_source:dev?null:'JHCIS',development_pending:false}))};
      }
      if(name==='save_growth_screening_v190'){writes++;mode='initial';return {data:{ok:true}}}
      throw Error(name);
    }};
    const getSharedProfile=async()=>current;
    const getSharedSupabase=async()=>transport;
    const sharedCall=(_key,call)=>call();
    const isPortalViewActive=view=>view==='overview';
    const bindPortalActivation=(view,cb)=>{if(view==='overview')queueMicrotask(cb)};
    window.setup={counts:m=>{mode=m;return refreshChildCounts()},pending:m=>{mode=m;void refreshChildCounts()},finish:()=>finish(),
      hits:()=>hits,snapshot:()=>snapshotCalls,writes:()=>writes,
      save:()=>saveField(transport,'save_growth_screening_v190',{p_session_id:'fixture-s'}),};
    void initCareDashboard1860('fixture','none');
   })()`});
   const grow=p.locator('[data-child-task="growth"] [data-care60-child-count]'),dev=p.locator('[data-child-task="child_development"] [data-care60-child-count]');
   await p.getByRole('heading',{name:'งานที่ยังต้องทำ'}).waitFor();
   await p.waitForFunction(()=>document.querySelector('[data-child-task="growth"] small')?.textContent.includes('0 คน'));
   assert.match(await dev.innerText(),/คงเหลือ 0 คน/);
   assert.equal(await p.evaluate(()=>setup.hits()),1);
   await p.locator('[data-child-task="child_development"]').click();
   const late = p.locator('#child239 [data-row=complete_late]');
   const timely = p.locator('#child239 [data-row=complete]');
   assert.match(await late.innerText(),/ครบแล้ว · นอกช่วง/);
   assert.match(await timely.innerText(),/ครบแล้ว/);
   const colors=row=>row.evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).backgroundColor]);
   assert.deepEqual(await colors(late),['rgb(7, 99, 68)','rgb(225, 250, 237)']);
   assert.deepEqual(await colors(late),await colors(timely));
   assert.equal(await p.locator('#child239 [data-row=due],#child239 [data-row=partial]').count(),0);
   await p.getByRole('button',{name:'ปิด ×'}).click();
   await p.locator('[data-child-task="growth"]').click();
   assert.equal(await p.getByRole('button',{name:/ครบแล้ว · จาก JHCIS/}).count(),2);
   await p.getByRole('button',{name:'ปิด ×'}).click();
   for(const mode of ['failed','missing']){
    await p.evaluate(m=>setup.counts(m),mode);
    assert.match(await grow.innerText(),/ไม่ได้/);assert.match(await dev.innerText(),/ไม่ได้/);
   }
   await p.evaluate(()=>setup.counts('pending'));
   assert.match(await grow.innerText(),/125 คน/);assert.match(await dev.innerText(),/2 คน/);
   assert.match(await dev.innerText(),/50\.0%/);
   assert.match(await dev.innerText(),/ครบแล้ว · นอกช่วง 1 คน/);
   assert.match(await grow.innerText(),/1\.6%/);
   assert.equal(await p.locator('.child-progress').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
   await p.evaluate(()=>setup.counts('empty'));
   assert.match(await dev.innerText(),/ไม่มีเป้าหมาย/);
   await p.evaluate(()=>setup.pending('delayed'));
   assert.match(await grow.innerText(),/กำลังโหลด/);
   await p.evaluate(()=>setup.save()); // real confirmed-save event
   await p.waitForFunction(()=>document.querySelector('[data-child-task="growth"] small')?.textContent.includes('0 คน'));
   await p.evaluate(()=>setup.finish());
   assert.match(await grow.innerText(),/0 คน/);assert.match(await dev.innerText(),/0 คน/);
   assert.equal(await p.evaluate(()=>setup.writes()),1);
   assert.equal(await p.evaluate(()=>setup.snapshot()),0);
   await p.close();
   console.log('PASS actual CARE cards/detail, one fetch, failures not zero, confirmed save refresh and stale reply ignored at width',width);
  }
 }finally{await b.close();}
}

(async()=>{await sql();await browser()})().catch(e=>{console.error(e);process.exitCode=1;});
