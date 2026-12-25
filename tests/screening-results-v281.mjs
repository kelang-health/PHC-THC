// Synthetic people only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {resultModel,describe} from '../summary-picture-v279.mjs';
const db=new PGlite();
await db.exec(`create schema auth;create schema private;
create role anon;create role authenticated;create role service_role;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table profiles(user_id uuid,active boolean,role text);
insert into profiles select md5(i::text)::uuid,i<>4,(array['admin','staff','user','admin'])[i] from generate_series(1,4) i;
create function private.community_key(v text) returns text language sql as $$select lower(btrim(v))$$;
create function private.field_period_start_v200() returns date language sql as $$select date '2026-10-01'$$;
create table field_work_items_v200(source_pcucode text,source_pid bigint,task_type text,community text,birth_date date,period_start date);
create table houses(source_pcucode text,hcode int,community text);
create table health_persons(house_pcucode text,hcode int,active boolean,service_population_eligible boolean,has_dm boolean,has_ht boolean,birth_date date);
create table health_ncd_screenings(id int,source_pcucode text,source_pid bigint,screened_on date,recorded_at timestamptz,record_mode text,bp_status text,glucose_status text);
create table health_growth_screenings(id int,source_pcucode text,source_pid bigint,screened_at timestamptz,created_at timestamptz,nutrition_result jsonb);
create table child_development_screenings(id int,source_pcucode text,source_pid bigint,screened_at timestamptz,overall_status text);
create table screening_sessions(id int,source_pcucode text,source_pid bigint,route text,screening_date date,updated_at timestamptz,elderly9_status text);
create table elderly9_domain_results(session_id int,domain_code text,status text);
insert into field_work_items_v200 select 'x',i,'ncd',case when i<4 then 'A' else 'B' end from generate_series(1,5) i;
insert into field_work_items_v200 values('x',10,'growth','A'),('x',11,'growth','A'),('x',20,'elderly9','A'),('x',21,'elderly9','A'),('x',22,'elderly9','B');
insert into health_ncd_screenings values
 (1,'x',1,'2026-10-02','2026-10-02','production','ความดันสูงระดับ 1 ควรตรวจยืนยัน · ค่าเฉลี่ย 150/85','น้ำตาลอดอาหารสูง สงสัยเบาหวาน ต้องตรวจยืนยัน'),
 (2,'x',1,'2026-10-05','2026-10-05','production','Optimal','อยู่ในช่วงคัดกรองปกติ'),
 (3,'x',2,'2026-10-03','2026-10-03','production','BP at risk · ค่าเฉลี่ย 125/85','น้ำตาลอดอาหาร 100-125 กลุ่มเสี่ยง/IFG'),
 (4,'x',3,'2026-10-03','2026-10-03','test','Optimal','อยู่ในช่วงคัดกรองปกติ'),
 (5,'x',4,'2026-10-04','2026-10-04',null,'พบค่าความดันระดับ 3/อันตรายอย่างน้อย 1 ครั้ง','new wording'),
 (6,'x',5,'2026-09-30','2026-09-30','production','Optimal','อยู่ในช่วงคัดกรองปกติ');
insert into health_growth_screenings values
 (1,'x',10,'2026-10-02','2026-10-02','{"overall_code":"needs_followup","weight_for_height":{"label":"ผอม"},"height_for_age":{"label":"เตี้ย"}}'),
 (2,'x',11,'2026-10-02','2026-10-02','{"overall_code":"good_growth","weight_for_height":{"label":"สมส่วน"},"height_for_age":{"label":"สูง"},"weight_for_age":{"label":"น้ำหนักตามเกณฑ์"}}');
insert into screening_sessions values(1,'x',20,'elderly_60_plus','2026-10-02','2026-10-02','complete'),(2,'x',21,'elderly_60_plus','2026-10-02','2026-10-02','in_progress'),(3,'x',22,'elderly_60_plus','2026-10-02','2026-10-02','complete');
insert into elderly9_domain_results select 1,d,case when d in('oral','depression') then 'observation' else 'normal' end from unnest(array['mobility','vision','oral','cognition','adl','urinary','hearing','nutrition','depression']) d;
insert into elderly9_domain_results values(2,'vision','normal'),(3,'vision','normal');
insert into houses values('x',1,'A');
insert into health_persons values('x',1,true,true,true,true,'1960-01-01'),('x',1,true,true,false,true,'1960-01-01'),('x',1,true,true,true,false,'2000-01-01'),('x',1,false,true,true,false,'1960-01-01');`);
const dir=new URL('../supabase/migrations/',import.meta.url),file=fs.readdirSync(dir).find(x=>x.endsWith('_admin_screening_result_groups_v281.sql'));
await db.exec(fs.readFileSync(new URL(file,dir),'utf8'));
const uid=i=>db.query("select set_config('test.uid',md5($1)::uuid::text,false)",[String(i)]);
const report=async(s='2026-10-01',e='2026-10-31')=>(await db.query('select public.admin_screening_result_groups_v281($1,$2) r',[s,e])).rows[0].r;
const check=async(label,fn)=>{await fn();console.log('PASS',label);};
await check('anonymous, staff, volunteer and inactive admin are refused',async()=>{for(const i of [0,2,3,4]){await uid(i);await assert.rejects(report(),{code:'42501'});}});
await check('only signed-in users may call it',async()=>{
 const rows=(await db.query("select has_function_privilege(r,'public.admin_screening_result_groups_v281(date,date)','execute') ok from unnest(array['anon','authenticated','service_role']) r")).rows;
 assert.deepEqual(rows.map(r=>r.ok),[false,true,false]);
});
await uid(1);
await check('date limits',async()=>{await assert.rejects(report('2026-10-31','2026-10-01'),/INVALID_DATE_RANGE/);await assert.rejects(report('2026-10-01','2999-01-01'),/INVALID_DATE_RANGE/);});
const data=await report(),of=(m,item)=>Object.fromEntries(m.sections.find(s=>s.item===item).rows.map(r=>[r.label,r.n]));
await check('NCD: latest real record per person, groups add up, unknown wording is kept',async()=>{
 const m=resultModel(data,{type:'ncd'});
 assert.equal(m.target,5);assert.equal(m.screened,3);
 assert.deepEqual(of(m,'bp'),{'ปกติ':1,'กลุ่มเสี่ยง':1,'สงสัยป่วย ต้องตรวจยืนยัน':1});
 assert.deepEqual(of(m,'dm'),{'ปกติ':1,'เสี่ยง หรือควรตรวจซ้ำ':1,'สงสัยป่วย ต้องตรวจยืนยัน':0,'ยังไม่มีผล':1});
 for(const item of ['bp','dm'])assert.equal(m.sections.find(s=>s.item===item).total,m.screened);
 assert.deepEqual(of(m,'known'),{'ความดันสูงอย่างเดียว':1,'เบาหวานอย่างเดียว':0,'เบาหวานและความดันสูง':1});
 assert.equal(resultModel(data,{type:'ncd',community:'a'}).screened,2);
});
await check('nutrition groups, missing index is not counted as normal',async()=>{
 const m=resultModel(data,{type:'growth'});
 assert.equal(of(m,'weight_for_height')['ผอม'],1);assert.equal(of(m,'weight_for_age')['นอกช่วงกราฟอ้างอิง'],1);assert.equal(of(m,'overall')['สูงดีสมส่วน'],1);
});
await check('elderly: domains, unfinished check, small depression number hidden in one community',async()=>{
 const m=resultModel(data,{type:'elderly9'});
 assert.deepEqual(of(m,'people'),{'ไม่พบความเสี่ยงทั้ง 9 ด้าน':1,'พบความเสี่ยง 1 ด้านขึ้นไป':1,'ยังตรวจไม่ครบ':1});
 const rows=m.sections[1].rows;assert.equal(rows.length,9);assert.equal(rows.find(r=>r.label==='การมองเห็น').percent,0);assert.equal(of(m,'domains')['ซึมเศร้า'],1);
 const a=resultModel(data,{type:'elderly9',community:'a',scope:'A'});assert.equal(of(a,'domains')['ซึมเศร้า'],null);assert(describe(a).includes('ซึมเศร้า น้อยกว่า 5 คน'));
 assert.equal(of(resultModel(data,{type:'elderly9',community:'b'}),'domains')['ซึมเศร้า'],null,'zero looks the same as a few');
});
await check('counts only, and a new group is never dropped',async()=>{
 assert(!/source_pid|display_name|house_no/.test(JSON.stringify(data)));
 const more={...data,rows:[...data.rows,['a','growth','weight_for_height','ใหม่',2]]};
 assert.equal(of(resultModel(more,{type:'growth'}),'weight_for_height')['ผลอื่น'],2);
 assert.throws(()=>resultModel(data,{type:'followup_bp'}));
});
await check('one community: under 5 is never numbered, nor recoverable from the total',async()=>{
 const make=(type,item,groups)=>resultModel({...data,rows:[['a',type,'target','all',99],...Object.entries(groups).map(([g,n])=>['a',type,item,g,n])]},{type,community:'a'}).sections.find(s=>s.item===item).rows;
 const show=rows=>rows.map(r=>r.text||r.n);
 const F='น้อยกว่า 5 คน',M='5 คนขึ้นไป';
 assert.deepEqual(show(make('ncd','dm',{normal:444,risk:57,suspect:8,low:1})),[444,57,M,F]);
 assert.deepEqual(show(make('ncd','bp',{normal:212,risk:224,suspect:60,low:14})),[212,224,60,14],'nothing small, nothing hidden');
 assert.deepEqual(show(make('growth','weight_for_height',{'ผอม':5,'ค่อนข้างผอม':3,'สมส่วน':22,'ท้วม':2,unread:5})),[5,F,22,F,F,F,5]);
 assert.deepEqual(show(make('elderly9','people',{clear:265,found:160,partial:3})),[265,160,3],'unfinished checks are not a health result');
 assert.deepEqual(show(make('child_development','overall',{preliminary_normal:9})),[9,F],'an empty group gives nobody away');
 assert.deepEqual(show(make('child_development','overall',{preliminary_normal:9,needs_further_assessment:1})),[M,F]);
 // Every small table: what is shown must fit at least two answers for each hidden group that has people.
 for(let a=0;a<9;a++)for(let b=0;b<9;b++)for(let c=0;c<9;c++){
  const real=[a,b,c],rows=make('growth','overall',{good_growth:a,monitor:b,needs_followup:c}),sum=a+b+c,fits=[];
  for(let x=0;x<=sum;x++)for(let y=0;x+y<=sum;y++){const t=[x,y,sum-x-y];if(rows.every((r,i)=>r.text===F?t[i]<5:r.text===M?t[i]>=5:t[i]===r.n))fits.push(t);}
  real.forEach((n,i)=>{if(n<5)assert.equal(rows[i].n,null);if(n&&n<5&&(sum-n>0)&&real.some((v,j)=>j!==i&&v>=5))assert(new Set(fits.map(t=>t[i])).size>1,JSON.stringify(real));});
 }
 const all=resultModel({...data,rows:[['a','ncd','dm','low',1]]},{type:'ncd'});assert.equal(all.hidden,false);assert.equal(all.sections[1].rows.at(-1).n,1,'all communities keep real numbers');
});
await db.close();
