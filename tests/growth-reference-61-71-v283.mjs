// Synthetic children only. Runs the real v2.0.4 growth migration, then this one.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),dir=new URL('../supabase/migrations/',import.meta.url),files=fs.readdirSync(dir),sql=end=>fs.readFileSync(new URL(files.find(f=>f.endsWith(end)),dir),'utf8');
await db.exec(`create schema private;create schema auth;create role anon;create role authenticated;create role service_role;
create function auth.uid() returns uuid language sql as $$select null::uuid$$;
create function private.health_can_access_person(text,bigint) returns boolean language sql as $$select true$$;
create table app_settings(key text primary key,value jsonb,updated_at timestamptz);
create table health_persons(source_pcucode text,source_pid bigint,display_name text,gender text,house_pcucode text,hcode int);
create table houses(source_pcucode text,hcode int,house_no text,moo text,community text,volunteer_pid text);
create table screening_sessions(id uuid,source_pcucode text,source_pid bigint,route text,age_months int,updated_at timestamptz);
create table health_growth_screenings(id uuid primary key default gen_random_uuid(),session_id uuid,source_pcucode text,source_pid bigint,screened_at timestamptz default now(),age_months int,weight_kg numeric,height_cm numeric,interpretation_code text,interpretation_label text,reference_version text,screened_by uuid,created_at timestamptz default now(),nutrition_result jsonb);`);
await db.exec(sql('_growth_nutrition_doh_v204.sql'));await db.exec(sql('_growth_nutrition_selfcheck_v204.sql'));
await db.exec(`insert into health_persons values('x',1,'a','male'),('x',2,'b','female'),('x',3,'c','male'),('x',4,'d','male'),('x',5,'e','male');
insert into health_growth_screenings(source_pcucode,source_pid,age_months,weight_kg,height_cm) values('x',1,66,19.5,112),('x',2,71,14,104),('x',3,40,17,125),('x',4,60,18,110),('x',5,72,21,116);
update health_growth_screenings g set nutrition_result=private.growth_interpret_v204(age_months,(select gender from health_persons p where p.source_pid=g.source_pid),weight_kg,height_cm);
update health_growth_screenings set interpretation_code=nutrition_result->>'overall_code',interpretation_label=nutrition_result->>'overall_label';`);
const all=async()=>(await db.query('select * from health_growth_screenings order by source_pid')).rows;
const before=await all();assert.equal(before[0].interpretation_code,'reference_unavailable');assert.equal(before[1].interpretation_code,'reference_unavailable');
await db.exec(sql('_growth_reference_61_71_months_v283.sql'));
const after=await all(),read=['nutrition_result','interpretation_code','interpretation_label'];
after.forEach((r,i)=>{for(const k of Object.keys(r))if(i>1||!read.includes(k))assert.deepEqual(r[k],before[i][k],`${k} of child ${i+1}`);});
assert.equal(after[0].interpretation_code,'good_growth');assert.equal(after[1].interpretation_code,'needs_followup');
assert.equal(after[1].nutrition_result.height_for_age.level,1);assert.equal(after[1].nutrition_result.weight_for_age.level,1);
assert.equal(after[2].interpretation_code,'reference_unavailable','an impossible height stays unread');
console.log('PASS only the reading of 61-71 month results changes');
const kept=(await db.query('select * from private.growth_results_before_61_71m_v283')).rows;
assert.equal(kept.length,2);for(const k of kept)assert.deepEqual(k.nutrition_result,before.find(b=>b.id===k.id).nutrition_result);
for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_table_privilege($1,'private.growth_results_before_61_71m_v283','select') ok",[role])).rows[0].ok,false);
console.log('PASS earlier results are kept, and closed to app users');
const ref=(await db.query("select * from private.growth_age_reference_v204 where age_months between 58 and 71 order by sex,metric,age_months")).rows;
for(let i=1;i<ref.length;i++){const a=ref[i-1],b=ref[i];if(a.sex!==b.sex||a.metric!==b.metric)continue;
 for(const k of ['level1_high','level2_high','level3_high','level4_high']){const step=b[k]-a[k];assert(step>=0&&step<=0.7,`${b.age_months} ${b.sex} ${b.metric} ${k} ${step}`);}
 assert(+b.min_value<+b.level1_high&&+b.level1_high<+b.level2_high&&+b.level2_high<+b.level3_high&&+b.level3_high<+b.level4_high&&+b.level4_high<+b.max_value);}
console.log('PASS cut-offs rise smoothly from 58 to 71 months');
await db.exec('delete from health_growth_screenings');assert.equal((await db.query('select count(*)::int n from private.growth_results_before_61_71m_v283')).rows[0].n,0);
console.log('PASS kept results go with the screening');await db.close();
