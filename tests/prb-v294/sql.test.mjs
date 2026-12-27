// The proposed SQL on a made-up database in memory (PGlite). No Cloud access. Run with @electric-sql/pglite installed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),dir=new URL('../../supabase/',import.meta.url),read=f=>fs.readFileSync(new URL(f,dir),'utf8');
await db.exec(`create schema auth;create schema private;create role anon;create role authenticated;create role service_role;
grant usage on schema private,auth to authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub','')::uuid,nullif(current_setting('test.uid',true),'')::uuid)$$;
create table auth.users(id uuid primary key);
create table public.profiles(user_id uuid primary key,display_name text,role text,community text,volunteer_pid bigint,active boolean);
insert into auth.users select md5(i::text)::uuid from generate_series(1,7) i;
insert into public.profiles select md5(i::text)::uuid,n,r,c,v,a from (values
 (1,'เจ้าหน้าที่','admin','',null,true),(2,'ประธาน A','staff','A',900,true),(3,'อสม หนึ่ง','user','A',101,true),
 (4,'อสม สอง','user','B',102,true),(5,'ประธานไม่มีบ้าน','staff','A',null,true),(6,'ปิดบัญชี','user','A',101,false),(7,'อสม สาม','user','A',103,true)) x(i,n,r,c,v,a);
create function private.community_key(v text) returns text language sql immutable as $$select lower(btrim(coalesce(v,'')))$$;
create function private.current_role() returns text language sql stable security definer as $$select role from public.profiles where user_id=auth.uid() and active$$;
create function private.current_community() returns text language sql stable security definer as $$select community from public.profiles where user_id=auth.uid() and active$$;
create function private.current_volunteer_pid() returns bigint language sql stable security definer as $$select volunteer_pid from public.profiles where user_id=auth.uid() and active$$;
create table public.app_settings(key text primary key,value jsonb,updated_at timestamptz default now());
create table public.volunteers(source_pid bigint,display_name text,community text,active boolean);
insert into public.volunteers values(900,'ประธาน A','A',true),(101,'หนึ่ง','A',true),(102,'สอง','B',true),(103,'สาม','A',true);
create table public.houses(id uuid primary key,source_pcucode text,hcode text,house_no text,moo text,community text,latitude float8,longitude float8,volunteer_pid bigint,review_required boolean default false,superseded_by uuid,verification_status text default 'verified_jhcis',house_id_11 text,unique(source_pcucode,hcode));
create table public.health_persons(source_pcucode text,source_pid bigint,house_pcucode text,hcode text,display_name text,birth_date date,active boolean default true,service_population_eligible boolean default true,jhcis_typelive smallint default 1,synced_at timestamptz default now(),primary key(source_pcucode,source_pid));
insert into public.houses(id,source_pcucode,hcode,house_no,moo,community,latitude,longitude,volunteer_pid,review_required) select md5('h'||h)::uuid,'06116',h::text,n,'1',c,la,lo,v,r from (values
 (1,'10','A',18.1,99.1,101,false),(2,'11','A',null,null,101,false),(3,'12','A',18.1,99.1,900,true),(4,'20','B',18.2,99.2,102,false),(5,'13','A',18.3,99.3,null,false),(6,'10','A',18.4,99.4,103,false)) x(h,n,c,la,lo,v,r);
insert into public.health_persons(source_pcucode,source_pid,house_pcucode,hcode,display_name,birth_date) values('06116',1,'06116','1','สมมติ ก','1950-01-01'),('06116',2,'06116','1','สมมติ ข','1970-01-01'),('06116',3,'06116','3','สมมติ ค','1960-01-01'),('06116',4,'06116','4','สมมติ ง','1955-01-01'),('06116',5,'06116','5','สมมติ จ',null),('06116',6,'06116','6','สมมติ ข','1970-01-01');
create table public.health_person_residence_status(source_pcucode text,source_pid bigint,house_pcucode text,hcode text,field_status text);
insert into public.health_person_residence_status values('06116',2,'06116','1','contact_unreachable');
create table public.screening_followups(id uuid primary key default gen_random_uuid(),source_pcucode text,source_pid bigint,followup_type text,domain_code text,priority text,status text default 'open',summary text,created_at timestamptz default now(),updated_at timestamptz default now(),completed_at timestamptz);
insert into public.screening_followups(source_pcucode,source_pid,followup_type,domain_code,priority,summary) values('06116',1,'elderly9','mobility','red','หกล้ม'),('06116',1,'elderly9','vision','orange','ตา'),('06116',4,'elderly9','vision','red','ตา');
create table private.ncd_main_targets_v2201(id uuid primary key,source_pcucode text,source_pid bigint,hcode text,owner_pid bigint,community text,kind text,screened_on date,due_on date,sbp numeric,dbp numeric,glucose_mg_dl numeric,glucose_type text,active boolean default true);
insert into private.ncd_main_targets_v2201 select md5('t'||i)::uuid,'06116',p,h,o,c,'bp',current_date-30,(now() at time zone 'Asia/Bangkok')::date+d,150,95,null,null,true from (values(1,1,'1',101,'A',-3),(2,2,'1',101,'A',0),(3,3,'3',900,'A',4),(4,4,'4',102,'B',-1)) x(i,p,h,o,c,d);
create table public.field_work_src(source_pcucode text,source_pid bigint,display_name text,hcode text,house_no text,community text,volunteer_pid bigint,task_type text,task_label text,status text);
insert into public.field_work_src values('06116',2,'สมมติ ข','1','10','A',101,'ncd','เบาหวาน ความดัน','due'),('06116',1,'สมมติ ก','1','10','A',101,'elderly9','ผู้สูงอายุ 9 ด้าน','partial'),('06116',3,'สมมติ ค','3','12','A',900,'ncd','เบาหวาน ความดัน','complete'),('06116',4,'สมมติ ง','4','20','B',102,'ncd','เบาหวาน ความดัน','due');
create view public.field_work_items_v200 as select * from public.field_work_src;
create function private.child_field_items_v241(text,bigint,text,text,integer,integer) returns table(source_pcucode text,source_pid bigint,display_name text,community text,house_no text,task_type text,task_label text,status text,growth_source text,development_pending boolean,sort_position bigint) language sql stable as $$select null::text,null::bigint,null::text,null::text,null::text,null::text,null::text,null::text,null::text,null::boolean,null::bigint where false$$;
create function public.report_snapshot_v2033(text,text,bigint) returns jsonb language sql stable as $$select '{"target_tasks":4,"complete_tasks":1,"tasks":[{"task_type":"ncd","task_label":"x","target":4,"complete":1}]}'::jsonb$$;
create function public.field_volunteer_tasks_v289() returns jsonb language sql stable as $$select '{"rows":[[101,"ncd",2,1,0]]}'::jsonb$$;
create table public.house_coordinate_audit(id bigint generated always as identity,house_id uuid,user_id uuid,role text,source text,old_latitude float8,old_longitude float8,new_latitude float8,new_longitude float8,accuracy_m float8,created_at timestamptz default now());
insert into public.house_coordinate_audit(house_id,user_id,role,source,old_latitude,old_longitude,new_latitude,new_longitude,accuracy_m) values(md5('h1')::uuid,md5('3')::uuid,'user','gps',18.1,99.1,18.101,99.1,12);
create table public.household_member_requests(id uuid default gen_random_uuid(),house_id uuid,status text,submitted_by uuid,full_name text,review_note text,linked_person_id bigint,created_at timestamptz default now());
insert into public.household_member_requests(house_id,status,submitted_by,full_name,review_note) values(md5('h1')::uuid,'pending',md5('3')::uuid,'สมมติ ใหม่',''),(md5('h4')::uuid,'needs_correction',md5('4')::uuid,'สมมติ อื่น','วันเกิดไม่ตรง');
create table public.user_line_links(app_user_id uuid,active boolean);insert into public.user_line_links values(md5('3')::uuid,true),(md5('4')::uuid,true);
create table private.svc_bookings_v268(source_pcucode text,source_pid bigint,status text,booked_at timestamptz default now());
create table public.health_ncd_screenings(source_pcucode text,source_pid bigint,house_pcucode text,hcode text,screened_on date);
insert into public.health_ncd_screenings values('06116',3,'06116','3',current_date);
alter table public.health_ncd_screenings add id uuid default gen_random_uuid(),add recorded_at timestamptz default now(),add record_mode text default 'production',add bp_status text,add glucose_status text;
alter table public.health_persons add has_dm boolean default false,add has_ht boolean default false;
create function private.field_period_start_v200() returns date language sql stable as $$select current_date-60$$;
alter table public.field_work_src add birth_date date,add period_start date default current_date-60;
create or replace view public.field_work_items_v200 as select * from public.field_work_src;
create table public.health_growth_screenings(id uuid default gen_random_uuid(),source_pcucode text,source_pid bigint,screened_at timestamptz default now(),created_at timestamptz default now(),nutrition_result jsonb);
create table public.child_development_screenings(id uuid default gen_random_uuid(),source_pcucode text,source_pid bigint,screened_at timestamptz default now(),overall_status text);
create table public.screening_sessions(id uuid primary key default gen_random_uuid(),source_pcucode text,source_pid bigint,route text,screening_date date default current_date,updated_at timestamptz default now(),elderly9_status text);
create table public.elderly9_domain_results(session_id uuid,domain_code text,status text);`);
// Real existing code where it matters: the follow-up scope and the house rights.
const grab=(file,name)=>{const s=read('migrations/'+file),a=s.search(new RegExp('create (or replace )?function '+name.replace('.','\\.')));return s.slice(a,s.indexOf('$$;',a)+3);};
await db.exec(grab('20261006225910_care_followup_overview_v2195.sql','private.screening_followup_scope_v2195'));
await db.exec(grab('20260917193000_jhcis_authoritative_verification_v2050.sql','private.health_can_access_house'));
await db.exec(grab('20260909090000_health_ncd_module.sql','private.health_can_access_person'));
const names=async()=>(await db.query("select count(*)::int n from pg_proc")).rows[0].n,before=await names();
const install=async()=>{for(const n of ['20261227074419_prb_tasks','20261227074634_prb_reviews','20261227074751_prb_results'])await db.transaction(t=>t.exec(read(`migrations/${n}_v294.sql`)));};await install();
const uid=i=>db.query('select md5($1)::uuid::text u',[String(i)]).then(r=>r.rows[0].u);
const as=async(i,fn)=>{await db.query("select set_config('test.uid',$1,false)",[i?await uid(i):'']);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}};
const call=async(sql,args=[])=>(await db.query('select public.'+sql+' v',args)).rows[0].v;
const denied=(p,re=/42501|permission denied|NOT_ALLOWED|DENIED|REQUIRED|NOT_ACTIVE/)=>assert.rejects(p,re);
const house=i=>db.query("select md5($1)::uuid::text u",['h'+i]).then(r=>r.rows[0].u);
const ok=n=>console.log('ok  ',n);

const u=await as(3,()=>call("prb_today_v294('community',null)"));
assert.equal(u.scope,'self');assert.deepEqual(u.buckets.urgent,{tasks:1,people:1,houses:1});assert.equal(u.buckets.overdue.tasks,1);assert.equal(u.buckets.today.tasks,1);assert.equal(u.buckets.unscreened.tasks,2);assert.equal(u.buckets.all.tasks,5);assert.equal(u.buckets.watch.tasks,1,'a 9-domain result that is not red is watched, not a task');assert.equal(u.buckets.all.people,2);assert.equal(u.coord_missing,1);
ok('volunteer: counts, own houses only even when asking for the community');
for(const [who,scope] of [[3,'self'],[2,'self'],[2,'community'],[5,'community'],[1,'all']])for(const b of ['urgent','overdue','today','unscreened','all','watch']){
 const t=await as(who,()=>call('prb_today_v294($1,null)',[scope])),l=await as(who,()=>call('prb_today_list_v294($1,null,$2,100,0)',[scope,b]));
 assert.equal(l.total,t.buckets[b].tasks);assert.equal(l.rows.length,l.total);assert.equal(new Set(l.rows.map(r=>r.key)).size,l.total);}
ok('every count equals its list, no row twice');
const c=await as(2,()=>call("prb_today_list_v294('community',null,'all',100,0)"));assert.ok(c.rows.every(r=>r.community==='A'));assert.deepEqual(c.rows.map(r=>r.rank),[...c.rows.map(r=>r.rank)].sort());
assert.equal((await as(1,()=>call("prb_today_v294('all',null)"))).buckets.overdue.tasks,2);
assert.equal((await as(2,()=>call("prb_today_v294('volunteer',101)"))).buckets.all.tasks,5);
await denied(as(2,()=>call("prb_today_v294('volunteer',102)")));await denied(as(6,()=>call('prb_today_v294()')));await denied(as(0,()=>call('prb_today_v294()')));await denied(as(5,()=>call("prb_today_v294('self',null)")),/SCOPE_NOT_READY/);
ok('chair stays in the community; closed and signed-out accounts are refused');
await db.exec('set role anon');await denied(call('prb_today_v294()'));await db.exec('reset role');
await db.exec('set role authenticated');for(const t of ['prb_reviews_v294','prb_followup_log_v294'])await denied(db.query('select * from private.'+t));await denied(call('prb_admin_digest_v294()'));await denied(db.query("select * from private.prb_items_v294('all',null)"));await db.exec('reset role');
ok('no direct table, private function or sender access');
assert.equal((await as(3,async()=>call('prb_house_tasks_v294($1)',[await house(1)]))).rows.length,6);const h4=await house(4);await denied(as(3,()=>call('prb_house_tasks_v294($1)',[h4])));await denied(as(2,()=>call('prb_house_tasks_v294($1)',[h4])));await denied(as(7,async()=>call('prb_pin_history_v294($1)',[await house(1)])));
const pin=await as(3,async()=>call('prb_pin_history_v294($1)',[await house(1)]));assert.equal(pin[0].moved_m,111);assert.equal(pin[0].accuracy_m,12);
const map=await as(2,()=>call("prb_field_map_v294('community',null,'')"));assert.equal(map.houses.length,5);assert.equal(map.houses.filter(h=>h.dup_point).length,2);assert.equal(map.houses.find(h=>h.latitude==null).coord_issue,'missing');await denied(as(1,()=>call('prb_field_map_v294()')),/COMMUNITY_REQUIRED/);
ok('house tasks, pin history and map follow the same rights');
const q=await as(2,()=>call("prb_quality_v294('duplicate_person')"));assert.deepEqual(q.counts,{duplicate_person:2,person_without_house:0,volunteer_mismatch:1,duplicate_house:2,missing_birth:1,stale:0});await denied(as(3,()=>call('prb_quality_v294()')));
const add=()=>as(2,()=>call("prb_review_add_v294('duplicate_person','person:06116:2','ตรวจ')"));assert.equal((await add()).duplicate,false);assert.equal((await add()).duplicate,true);
await denied(as(2,()=>call("prb_review_add_v294('duplicate_person','person:06116:4','')")));await assert.rejects(as(2,()=>call("prb_review_add_v294('duplicate_person','person:06116:2','1234567890123')")),/NOTE_NOT_ALLOWED/);
assert.equal((await as(3,()=>call("prb_review_add_v294('deceased','person:06116:1','ญาติแจ้ง')"))).ok,true);await denied(as(3,()=>call("prb_review_add_v294('moved','person:06116:4','')")));
const mine=await as(3,()=>call('prb_review_list_v294()'));assert.equal(mine.total,1);assert.equal((await as(2,()=>call('prb_review_list_v294()'))).total,2);assert.equal((await as(4,()=>call('prb_review_list_v294()'))).total,0);
const id=mine.rows[0].id;await denied(as(2,()=>call("prb_review_set_v294($1,'resolved','ตรวจแล้ว')",[id])));await assert.rejects(as(1,()=>call("prb_review_set_v294($1,'returned','')",[id])),/REASON/);assert.equal((await as(1,()=>call("prb_review_set_v294($1,'returned','ขอหลักฐานเพิ่ม')",[id]))).changed,true);
assert.equal((await as(3,()=>call('prb_review_list_v294()'))).rows[0].history.length,2);assert.equal((await db.query('select count(*)::int n from public.health_persons where active')).rows[0].n,6);
ok('review queue: no duplicates, officer decides with a reason, nobody is merged or removed');
const reqs=i=>as(i,()=>call('prb_member_requests_v294()'));assert.deepEqual([(await reqs(3)).length,(await reqs(2)).length,(await reqs(7)).length,(await reqs(4))[0].review_note],[1,1,0,'วันเกิดไม่ตรง']);ok('own member requests with the reason');
const f=(await db.query("select id from public.screening_followups where domain_code='vision' and source_pid=1")).rows[0].id;await db.query("update public.screening_followups set status='done',completed_at=now() where id=$1",[f]);const fh=await as(3,()=>call('prb_followup_history_v294($1)',[f]));assert.deepEqual(fh.rows.map(r=>[r.from,r.to]),[['open','done']]);await denied(as(4,()=>call('prb_followup_history_v294($1)',[f])));
assert.equal((await as(3,()=>call('prb_today_v294()'))).buckets.urgent.tasks,1);ok('closing one topic keeps the others open and leaves history');
const b=await as(2,()=>call('prb_chair_board_v294()'));assert.deepEqual([b.totals.volunteers,b.totals.houses,b.totals.houses_without_volunteer,b.totals.requests_waiting,b.totals.not_reached],[3,5,1,1,1]);assert.deepEqual(b.volunteers.map(v=>v.display_name),[...b.volunteers.map(v=>v.display_name)].sort());await denied(as(3,()=>call('prb_chair_board_v294()')));await denied(as(1,()=>call('prb_chair_board_v294()')));ok('chair board');
// Results by group: made-up people of every kind, compared with the officer function that is already in use.
await db.exec('begin');
await db.exec(`insert into public.health_persons(source_pcucode,source_pid,house_pcucode,hcode,display_name,birth_date,has_dm,has_ht) select '06116',i,'06116',h,'ผล '||i,b::date,dm,ht from (values
 (20,'1','1975-01-01',false,false),(21,'2','1975-01-01',false,true),(22,'3','1975-01-01',true,true),(23,'4','1975-01-01',true,false),(24,'1','2023-06-01',false,false),(25,'2','2023-06-01',false,false),(26,'1','1950-01-01',false,false),(27,'2','1950-01-01',false,false),(28,'4','1950-01-01',false,false),(29,'5','1975-01-01',false,false)) x(i,h,b,dm,ht);
insert into public.field_work_src(source_pcucode,source_pid,hcode,community,task_type,status,birth_date) select '06116',i,h,c,t,'due',case when t='child_development' then (current_date-interval '30 months 10 days')::date end from (values
 (20,'1','A','ncd'),(21,'2','A','ncd'),(22,'3','A','ncd'),(23,'4','B','ncd'),(29,'5','A','ncd'),(24,'1','A','growth'),(25,'2','A','growth'),(24,'1','A','child_development'),(26,'1','A','elderly9'),(27,'2','A','elderly9'),(28,'4','B','elderly9')) x(i,h,c,t);
insert into public.health_ncd_screenings(source_pcucode,source_pid,screened_on,recorded_at,record_mode,bp_status,glucose_status) select '06116',i,current_date-d,now()-d*interval '1 day',m,b,g from (values
 (20,9,'production','ความดันสูงระดับ 1 ควรตรวจยืนยัน','น้ำตาลอดอาหารสูง'),(20,2,'production','BP at risk · 134/86','น้ำตาลอดอาหาร 100-125 กลุ่มเสี่ยง/IFG'),(21,2,'production','พบค่าความดันระดับ 3/อันตราย','คำใหม่ที่ไม่รู้จัก'),(22,1,'test','Optimal','อยู่ในช่วงคัดกรองปกติ'),(22,90,'production','Optimal','อยู่ในช่วงคัดกรองปกติ'),(23,2,'production','Optimal','น้ำตาลต่ำ')) x(i,d,m,b,g);
insert into public.health_growth_screenings(source_pcucode,source_pid,nutrition_result) values('06116',24,'{"overall_code":"needs_followup","weight_for_height":{"label":"ผอม"},"height_for_age":{"label":"เตี้ย"}}'),('06116',25,'{"overall_code":"good_growth","weight_for_height":{"label":"สมส่วน"},"height_for_age":{"label":"สูง"},"weight_for_age":{"label":"น้ำหนักตามเกณฑ์"}}');
insert into public.child_development_screenings(source_pcucode,source_pid,overall_status) values('06116',24,'needs_further_assessment');
insert into public.screening_sessions(id,source_pcucode,source_pid,route,elderly9_status) select md5('s'||i)::uuid,'06116',i,'elderly_60_plus',st from (values(26,'complete'),(27,'in_progress'),(28,'complete')) x(i,st);
insert into public.elderly9_domain_results select md5('s26')::uuid,d,case when d in('oral','depression') then 'observation' else 'normal' end from unnest(array['mobility','vision','oral','cognition','adl','urinary','hearing','nutrition','depression']) d;
insert into public.elderly9_domain_results values(md5('s27')::uuid,'vision','normal'),(md5('s28')::uuid,'vision','observation');`);
await db.exec(grab('20261224235110_admin_screening_result_groups_v281.sql','public.admin_screening_result_groups_v281').replace(/\$\$;?$/,'$$$$;'));
const res=await as(2,()=>call('prb_results_v294()')),old=(await as(1,()=>call("admin_screening_result_groups_v281(current_date-60,(now() at time zone 'Asia/Bangkok')::date)"))).rows.filter(r=>r[0]==='a'&&!['target','screened'].includes(r[2])).map(r=>r.slice(1));
assert.ok(old.length>20);const sorted=x=>x.map(r=>r.join('|')).sort();assert.deepEqual(sorted(res.rows.filter(r=>r[1]!=='progress')),sorted(old),'same groups and numbers as the officer picture');ok('results by group: same numbers as the function already in use');
let seen=0;for(const [job,item,g,n] of res.rows){const l=await as(2,()=>call('prb_results_list_v294($1,$2,$3,100,0)',[job,item,g]));assert.equal(l.total,n);assert.equal(l.rows.length,n);assert.equal(new Set(l.rows.map(r=>r.source_pid)).size,n);for(const r of l.rows)assert.ok(![4,23,28].includes(r.source_pid),'nobody from the other community');seen+=n;}assert.ok(seen>30);
const risk=await as(2,()=>call("prb_results_list_v294('ncd','bp','risk')"));assert.deepEqual([risk.rows[0].source_pid,risk.rows[0].volunteer,risk.rows[0].detail],[20,'หนึ่ง','BP at risk · 134/86'],'latest record wins');assert.equal((await as(2,()=>call("prb_results_list_v294('elderly9','people','found')"))).rows[0].detail,'depression,oral');
await db.exec("update public.houses set house_no='9/2' where id=md5('h5')::uuid");const byHouse=(await as(2,()=>call("prb_results_list_v294('ncd','progress','waiting')"))).rows.map(r=>r.house_no);assert.deepEqual(byHouse,[...byHouse].sort((a,b)=>parseInt(a)-parseInt(b)),'9/2 comes before 10');assert.equal(byHouse[0],'9/2');
const two=async o=>(await as(2,()=>call("prb_results_list_v294('ncd','progress','waiting',1,$1)",[o]))).rows[0].source_pid;assert.notEqual(await two(0),await two(1));
// A volunteer gets the same page for the houses in their own care, whatever scope or person is asked for.
{const pid=(await db.query('select volunteer_pid from public.profiles where user_id=$1',[(await db.query("select user_id from public.profiles where role='user' and volunteer_pid=101")).rows[0].user_id])).rows[0].volunteer_pid;assert.equal(Number(pid),101);
 const mine=await as(3,()=>call('prb_results_v294()')),same=await as(3,()=>call("prb_results_v294('community',102)"));assert.deepEqual(mine.rows,same.rows,'scope cannot be widened');
 const own=new Set((await db.query("select p.source_pid from public.health_persons p join public.houses h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode where h.volunteer_pid=101")).rows.map(r=>Number(r.source_pid)));let n=0;
 for(const [job,item,g,c] of mine.rows){const l=await as(3,()=>call('prb_results_list_v294($1,$2,$3)',[job,item,g]));assert.equal(l.total,c);for(const r of l.rows)assert.ok(own.has(r.source_pid),'own houses only');n+=c;}assert.ok(n>0);ok('a volunteer sees results of own houses only');}
// Refer = marked red by the system and still open. Closing it brings the person back to "at risk".
{await db.exec("insert into public.screening_followups(source_pcucode,source_pid,followup_type,domain_code,priority) values('06116',26,'elderly9','depression','red')");
 const num=async(item,g)=>((await as(2,()=>call('prb_results_v294()'))).rows.find(r=>r[0]==='elderly9'&&r[1]===item&&r[2]===g)||[])[3]||0;
 assert.deepEqual([await num('people','refer'),await num('people','found'),await num('depression','refer'),await num('oral','observation')],[1,0,1,1]);
 await db.exec("update public.screening_followups set status='done' where source_pid=26");assert.deepEqual([await num('people','refer'),await num('people','found'),await num('depression','observation')],[0,1,1]);await db.exec('delete from public.screening_followups where source_pid=26');ok('normal, at risk and refer follow what is stored');}
await db.exec('rollback');
for(const i of [0,1,6]){await denied(as(i,()=>call('prb_results_v294()')));await denied(as(i,()=>call("prb_results_list_v294('ncd','bp','risk')")));}await denied(as(2,()=>db.query("select * from private.prb_results_v294('community',null)")));ok('results by group: every number equals its list, own community only');
const digest=async()=>{await db.exec('set role service_role');try{return await call('prb_admin_digest_v294()');}finally{await db.exec('reset role');}};const dg=await digest(),home=await as(1,()=>call("prb_today_v294('all',null)"));
assert.deepEqual([dg.urgent,dg.overdue,dg.today,dg.coord_missing],[home.buckets.urgent.tasks,home.buckets.overdue.tasks,home.buckets.today.tasks,home.coord_missing],'same numbers as the officer home page');assert.deepEqual(Object.keys(dg).sort(),['as_of','coord_missing','no_volunteer','overdue','review_open','today','urgent']);for(const [k,v] of Object.entries(dg))if(k!=='as_of')assert.equal(typeof v,'number',k);
for(const i of [1,2,3])await denied(as(i,()=>call('prb_admin_digest_v294()')));assert.equal((await db.query("select coalesce(nullif(current_setting('request.jwt.claims',true),''),'none') c")).rows[0].c.includes('authenticated'),false,'no officer identity is left behind');ok('Telegram totals: service only, same as the home page, numbers only');
const ins=await as(1,()=>call('prb_insight_v294()'));assert.equal(ins.communities.length,2);assert.equal(ins.communities[0].groups[0].n,null,'small group is hidden');assert.equal(ins.trend.month[0][2],null);assert.deepEqual(Object.keys(ins.trend).sort(),['month','quarter','year']);for(const [k,r] of Object.entries(ins.trend))assert.ok(r.length>0&&r.every(x=>/^\d{4}-\d\d$/.test(x[0])),k);assert.ok(ins.trend.year.every(x=>x[0].endsWith('-10')),'fiscal year starts in October');assert.ok(ins.trend.quarter.every(x=>/-(01|04|07|10)$/.test(x[0])));assert.equal(typeof ins.communities[0].repeat_open,'number');await denied(as(2,()=>call('prb_insight_v294()')));ok('area analysis: officers only, small groups hidden');
await db.exec(read('proposed/prb-v294-rollback.sql'));assert.equal(await names(),before);assert.equal((await db.query("select count(*)::int n from pg_class where relname like 'prb\\_%'")).rows[0].n,0);assert.equal((await db.query('select count(*)::int n from public.screening_followups')).rows[0].n,3);await install();ok('rollback removes only the new parts and it can be installed again');
