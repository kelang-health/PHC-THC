import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {reportTable,tableHtml} from '../community-summary-core-v2228.mjs';
const db=new PGlite();
await db.exec(`create schema auth;create schema private;
create role anon;create role authenticated;create role service_role;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table profiles(user_id uuid,active boolean,role text);
insert into profiles select md5(i::text)::uuid,i<>4,(array['admin','staff','user','admin'])[i] from generate_series(1,4) i;
create table private.ncd_main_sync_state_v2201(source_pcucode text,snapshot_at timestamptz);
create table private.cases(source_screen_id uuid,kind text,source_pcucode text,source_pid bigint,community text,screened_on date);
create function private.ncd_main_cases_v2201() returns setof private.cases language sql as $$select * from private.cases$$;
create function private.community_key(v text) returns text language sql as $$select lower(btrim(v))$$;
create table private.ncd_field_results_v2203(main_target_id uuid,kind text,measured_on date,period text,sequence int,fasting boolean);
insert into private.cases values
 (md5('1')::uuid,'bp','06116',1,'A','2025-12-01'),(md5('2')::uuid,'bp','06116',2,' a ','2025-12-01'),
 (md5('3')::uuid,'bp','06116',3,'B','2025-12-01'),(md5('4')::uuid,'dtx','06116',1,'A','2025-12-01'),
 (md5('5')::uuid,'dtx','06116',4,'B','2025-12-01'),(md5('6')::uuid,'dtx','06116',5,'','2025-12-01'),
 (md5('7')::uuid,'dtx','06116',6,'B','2025-11-30'),(md5('8')::uuid,'dtx','99999',7,'C','2025-12-01');
insert into private.ncd_field_results_v2203
 select md5(person::text)::uuid,'bp',d::date,p,s,null from generate_series(1,2) person
 cross join generate_series(timestamp '2025-12-02',timestamp '2025-12-08',interval '1 day') d
 cross join unnest(array['am','pm']) p cross join generate_series(1,2) s
 where not(person=2 and d::date=date '2025-12-05' and p='am' and s=1);
insert into private.ncd_field_results_v2203 values
 (md5('4')::uuid,'dtx','2025-12-02',null,null,true),(md5('5')::uuid,'dtx','2025-12-02',null,null,false),
 (md5('6')::uuid,'dtx','2025-12-09',null,null,true);
`);
const filename=fs.readdirSync(new URL('../supabase/migrations/',import.meta.url)).find(x=>x.endsWith('_admin_community_ncd_followup_v238.sql'));
await db.exec(fs.readFileSync(new URL('../supabase/migrations/'+filename,import.meta.url),'utf8'));
const uid=i=>db.query("select set_config('test.uid',md5($1)::uuid::text,false)",[String(i)]);
const stmt='select public.admin_community_ncd_followup_v238($1,$2,$3) result';
const report=async (type,s='2025-12-01',e='2025-12-08')=>(await db.query(stmt,[s,e,type])).rows[0].result;
const check=async(label,fn)=>{await fn();console.log('PASS',label)};
await check('anonymous, staff, volunteer, inactive rejected',async()=>{for(const i of [0,2,3,4]){await uid(i);await assert.rejects(report('bp'),{code:'42501'});}});
await check('restrict function ACL to authenticated',async()=>{
 const rows=(await db.query(`select r,has_function_privilege(r,'public.admin_community_ncd_followup_v238(date,date,text)','execute') ok
 from unnest(array['anon','authenticated','service_role']) r`)).rows;
 assert.deepEqual(rows.map(r=>r.ok),[false,true,false]);
 await uid(1);await db.exec('set role authenticated'); assert.equal((await report('bp')).available,false);await db.exec('reset role');
});
await check('missing snapshot is not a zero result',async()=>assert.deepEqual(await report('dtx'),{available:false}));
await db.exec("insert into private.ncd_main_sync_state_v2201 values ('06116','2025-12-08T03:00Z');");
await check('BP: complete consecutive run, interrupted run is partial, pending',async()=>{
 const data=await report('bp');assert.deepEqual(reportTable(data,'followup_bp').total.slice(1),[3,1,1,1,2,33.3]);
 assert.deepEqual(reportTable(data,'followup_bp','a').total.slice(1),[2,1,1,0,1,50]);
});
await check('DM: fasting, nonfasting, outside completion cutoff, other facility excluded',async()=>{
 const data=await report('dtx');assert.deepEqual(reportTable(data,'followup_dtx').total.slice(1),[3,1,1,1,2,33.3]);
 assert.deepEqual(reportTable(await report('dtx','2025-12-01','2025-12-09'),'followup_dtx').total.slice(1),[3,2,1,0,1,66.7]);
});
await check('date bounds and no accidental old report fallback',async()=>{
 await assert.rejects(report('invalid'),/INVALID_RANGE/);await assert.rejects(report('bp','2025-12-08','2025-12-01'),/INVALID_RANGE/);
 assert.deepEqual((await report('bp','2025-12-02')).communities,[]);
 assert.equal(reportTable(await report('bp'),'followup_dtx').total[1],null);
});
await check('payload & rendering aggregate only, unchanged legacy percentages',async()=>{
 const data=await report('dtx');assert(!/source_pid|main_target_id|source_screen_id|display_name|measured_on/.test(JSON.stringify(data)));
 const table=reportTable(data,'followup_dtx');assert(tableHtml(table).includes('บันทึกครบ'));
 const old={communities:[{community:'A',field_available:true,tasks:[{task_type:'growth',target:2,complete:1,due:1,partial:0}]}]};
 assert.equal(reportTable(old,'growth').total[6],50);
});
await db.close();
