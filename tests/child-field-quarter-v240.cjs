const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const strip=f=>read(f).replace(/^import[^\n]*\n/gm,'').replaceAll('export ','');
const migration=read('supabase/migrations/20261221082225_child_field_quarter_v240.sql');
const full={gross_motor:'normal',fine_motor_intelligence:'normal',receptive_language:'normal',expressive_language:'observation',personal_social:'normal'};
const developmentLabel='พัฒนาการเด็ก · พ้นช่วง';

async function sql(){
 const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
 const db=new PGlite();
 try{
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('fixture.uid',true),'')::uuid
    $$;
    create table public.health_persons(source_pcucode text,source_pid bigint,birth_date date,
     growth_previous_on date,growth_previous_weight_kg numeric,growth_previous_height_cm numeric);
    create table public.health_growth_screenings(id int,source_pcucode text,source_pid bigint,session_id int,screened_at timestamptz,weight_kg numeric,height_cm numeric);
    create table public.screening_sessions(id int,route text,screening_date date);
    create table public.child_development_screenings(id int,source_pcucode text,source_pid bigint,screened_at timestamptz,created_at timestamptz,domains jsonb);
    create table public.fixture_items(source_pcucode text,source_pid bigint,display_name text,community text,house_no text,task_type text,task_label text,status text);
    create function public.field_work_list_v2033(p_scope text,p_owner_pid bigint,p_task_type text,p_community text,p_limit integer,p_offset integer)
     returns setof public.fixture_items language sql stable as $$
     select * from public.fixture_items f where f.task_type=p_task_type and
     (p_community='' or f.community=p_community) and auth.uid() is not null
     and f.source_pcucode=case when auth.uid()='10000000-0000-0000-0000-000000000001' then 'T1' else 'T2' end
     order by f.source_pid limit least(p_limit,100) offset p_offset $$;
  `);
  // Install exact migration before using a clock-only substitution in this disposable DB.
  await db.exec(migration);
  await db.exec(migration.replace('create function','create or replace function').replaceAll('now()', "timestamptz '2026-12-21 03:00:00+00'"));
  await db.exec(`
    insert into health_persons select 'T1', i, case when i=3 then date '2021-12-24'
      when i=5 then date '2021-09-20' else date '2021-10-15' end,
      case when i=2 then date '2026-09-30' else date '2026-11-16' end,14,107
    from generate_series(1,10) i;
    insert into health_persons values ('T2',1,'2021-10-15','2026-11-16',14,107);
    insert into fixture_items
    select source_pcucode,source_pid,'fixture','test','A',task,'พัฒนาการเด็ก · พ้นช่วง','due'
    from health_persons cross join unnest(array['growth','child_development']) task;
    insert into screening_sessions values (1,'child_0_5','2026-12-01'),(2,'child_0_5','2026-12-02');
    insert into health_growth_screenings values
      (1,'T1',7,1,'2026-12-01 12:00+07',13,105),
      (2,'T1',8,2,'2026-12-02 12:00+07',13,0);
    insert into child_development_screenings values
      (1,'T1',1,'2026-12-20 12:00+07','2026-12-20 12:00+07','${JSON.stringify(full)}'),
      (2,'T1',2,'2026-11-14 23:59+07','2026-11-14 23:59+07','${JSON.stringify(full)}'),
      (3,'T1',4,'2027-01-01 00:00+07','2027-01-01 00:00+07','${JSON.stringify(full)}'),
      (4,'T1',9,'2026-12-20 12:00+07','2026-12-20 12:00+07','{"gross_motor":"normal"}'),
      (5,'T1',10,'2026-11-15 00:00+07','2026-11-15 00:00+07','${JSON.stringify(full)}');
  `);
  const call=(task,extra='')=>db.query(`select * from child_field_work_list_v240(p_task_type=>'${task}'${extra})`).then(r=>r.rows);
  await db.exec('set role anon');
  await assert.rejects(call('growth'),/permission denied/);
  await db.exec('reset role; set role authenticated');
  assert.equal((await call('growth')).length,0);
  await db.exec("select set_config('fixture.uid','10000000-0000-0000-0000-000000000001',false)");
  const grow=await call('growth'), dev=await call('child_development');
  const by=(rows,id)=>rows.find(r=>Number(r.source_pid)===id);
  assert.equal(grow.length,10);
  assert(grow.every(x=>x.source_pcucode==='T1'));
  assert.deepEqual([by(grow,1).growth_source,by(grow,1).status,by(grow,1).development_pending],['JHCIS','complete',false]);
  assert.deepEqual([by(grow,2).growth_source,by(grow,2).status],[null,'due']);
  assert.equal(by(grow,3).development_pending,false);
  assert.equal(by(grow,4).development_pending,true);
  assert.equal(by(grow,7).growth_source,'Cloud');
  assert.equal(by(grow,8).status,'due');
  assert.equal(by(dev,1).status,'complete_late');
  assert.equal(by(dev,2).status,'complete');
  assert.equal(by(dev,3),undefined);
  assert.equal(by(dev,5),undefined);
  assert.equal(by(dev,4).status,'due');
  assert.match(by(dev,4).task_label,/31\/12/);
  assert.equal(by(dev,9).status,'partial');
  assert.equal(by(dev,10).status,'complete_late');
  assert.equal((await call('growth',',p_limit=>1,p_offset=>1')).length,1);
  assert.equal((await call('ncd')).length,0);
  await db.exec("select set_config('fixture.uid','10000000-0000-0000-0000-000000000002',false)");
  assert.deepEqual((await call('growth')).map(r=>r.source_pcucode),['T2']);
  await db.exec('reset role');
  await db.exec(migration.replace('create function','create or replace function').replaceAll('now()', "timestamptz '2026-12-31 17:00:00+00'"));
  await db.exec("set role authenticated; select set_config('fixture.uid','10000000-0000-0000-0000-000000000001',false)");
  assert.equal((await call('child_development')).length,0);
  console.log('PASS exact migration installs; SQL scope, old/current growth, one status per child, within/late/partial/future, quarter rollover, pagination and grants');
 }finally{await db.close();}
}

async function browser(){
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  for(const width of [1440,390]){
   const p=await b.newPage({viewport:{width,height:850}});
   await p.setContent('<meta name="phc-release" content="2.0.240">');
   await p.addScriptTag({content:`(() => {
    ${strip('measure-check-v283.mjs')}
    ${strip('child-list-v239.mjs')}
    ${strip('phc-five-features-v190.mjs')}
    const writes=[], late=new Set([3]), dates=new Map([[1,{weight_kg:14,height_cm:107,source:'JHCIS'}],[3,{weight_kg:14,height_cm:107,source:'Cloud'}]]);
    const invalidateShared=()=>{};
    supabase={
     from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{enabled:true}})};return q},
     async rpc(name,a){
      if(name==='child_field_work_list_v240'){
       const task=a.p_task_type;
       return {data:[1,2,3].map(id=>({source_pcucode:'T1',source_pid:id,display_name:'fixture '+id,community:'test',house_no:'A',task_type:task,
         task_label:task==='growth'?'fixture ชั่งวัด':(late.has(id)?'fixture พ้นช่วง':'fixture ยังติดตามได้ถึง 31/12'),
         status:task==='growth'?(dates.has(id)?'complete':'due'):(late.has(id)?'complete_late':'due'),
         growth_source:task==='growth'?dates.get(id)?.source:null,development_pending:!late.has(id)}))};
      }
      if(name==='screening_plan_for_person_v2023')return {data:{source_pcucode:'T1',source_pid:a.p_source_pid,route:'child_0_5',age_years:5,age_months:61,dspm_target_months:60}};
      if(name==='child_quarter_result_v208')return {data:{start:'2026-10-01',growth:dates.get(a.p_pid)||null,development:null}};
      if(name==='growth_timeline_v204')return {data:[]};
      if(name==='ensure_screening_session_v2023')return {data:{session_id:'synthetic'}};
      throw Error(name);
     }
    };
    const saveField=async(client,name,args,_id,s)=>{
      writes.push(name);
      if(name==='save_growth_screening_v190')dates.set(s.source_pid,{weight_kg:args.p_weight_kg,height_cm:args.p_height_cm,source:'Cloud'});
      return {data:{ok:true}};
    };
    window.PHCFiveFeatures190={openAgeScreening};
    window.setup={list:task=>openChildList(supabase,task,'self',null),writes};
    injectStyle();
   })()`});
   await p.evaluate(()=>setup.list('growth'));
   await p.getByRole('button',{name:/fixture 1/}).click();
   await p.locator('[data-growth-weight]').waitFor();
   assert.equal(await p.locator('[data-child-save]').count(),0);
   assert.equal(await p.locator('[data-growth-weight]').inputValue(),'14');
   assert.match(await p.locator('[data-child-development-next]').innerText(),/ไปประเมิน/);
   await p.locator('[data-child-development-next]').click();
   await p.locator('[data-child-save]').waitFor();
   assert.equal(await p.evaluate(()=>setup.writes.length),0);
   await p.locator('.phc190-close').click();
   await p.getByRole('button',{name:'ปิด ×'}).click();
   await p.evaluate(()=>setup.list('child_development'));
   assert.match(await p.locator('#child239 [role=status]').innerText(),/บันทึกแล้วนอกช่วง 1 ราย/);
   await p.getByRole('button',{name:/fixture 2/}).click();
   await p.locator('[data-growth-weight]').fill('13.5');
   await p.locator('[data-growth-height]').fill('103');
   await p.locator('[data-growth-save]').click();
   await p.locator('[data-child-save]').waitFor();
   assert.deepEqual(await p.evaluate(()=>setup.writes),['save_growth_screening_v190']);
   await p.close();
   console.log('PASS worklist/modal entry points at width',width);
  }
 }finally{await b.close();}
}

(async()=>{await sql();await browser()})().catch(e=>{console.error(e);process.exitCode=1;});
