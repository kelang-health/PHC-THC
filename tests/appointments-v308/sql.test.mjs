// The proposed appointment SQL on a made-up database in memory (PGlite). No Cloud access. Run with @electric-sql/pglite installed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),dir=new URL('../../supabase/',import.meta.url),read=f=>fs.readFileSync(new URL(f,dir),'utf8');
await db.exec(`create schema auth;create schema private;create role anon;create role authenticated;create role service_role;
grant usage on schema private,auth to authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table public.profiles(user_id uuid primary key,display_name text,role text,community text,volunteer_pid bigint,active boolean);
insert into public.profiles select md5(i::text)::uuid,n,r,c,v,a from (values (1,'เจ้าหน้าที่','admin','',null::bigint,true),(2,'ประธาน A','staff','A',900,true),(3,'อสม หนึ่ง','user','A',101,true),
 (4,'อสม สอง','user','B',102,true),(5,'ประธาน B','staff','B',901,true),(6,'ปิดบัญชี','user','A',101,false),(7,'อสม สาม','user','A',103,true)) x(i,n,r,c,v,a);
create function private.community_key(v text) returns text language sql immutable as $$select lower(btrim(coalesce(v,'')))$$;
create function private.current_role() returns text language sql stable security definer as $$select role from public.profiles where user_id=auth.uid() and active$$;
create function private.current_volunteer_pid() returns bigint language sql stable security definer as $$select volunteer_pid from public.profiles where user_id=auth.uid() and active$$;
create table public.volunteers(source_pcucode text,source_pid bigint,display_name text,community text,active boolean,primary key(source_pcucode,source_pid));
insert into public.volunteers values('06116',900,'ประธาน A','A',true),('06116',101,'หนึ่ง','A',true),('06116',102,'สอง','B',true),('06116',103,'สาม','A',true);
create table public.houses(id uuid primary key,source_pcucode text,hcode text,house_no text,community text,volunteer_pid bigint,superseded_by uuid,verification_status text default 'verified_jhcis');
insert into public.houses(id,source_pcucode,hcode,house_no,community,volunteer_pid) select md5('h'||h)::uuid,'06116',h::text,'1'||h,c,v from (values (1,'A',101::bigint),(2,'A',900),(3,'A',null),(4,'B',102),(5,'A',103)) x(h,c,v);
create table public.health_persons(source_pcucode text,source_pid bigint,house_pcucode text,hcode text,display_name text,active boolean default true,primary key(source_pcucode,source_pid));
insert into public.health_persons(source_pcucode,source_pid,house_pcucode,hcode,display_name,active) select '06116',p,'06116',h,'สมมติ '||p,p<>9 from (values (1,'1'),(2,'1'),(3,'2'),(4,'3'),(5,'4'),(6,'5'),(9,'1')) x(p,h);`);
const grab=name=>{const s=read('migrations/20261227074419_prb_tasks_v294.sql'),a=s.indexOf('create function '+name);return s.slice(a,s.indexOf('$$;\n',a)+3);};
for(const f of ['private.prb_scope_v294','private.prb_houses_v294']){const t=grab(f);await db.exec(t);}
const objects=async()=>(await db.query("select (select count(*) from pg_proc)+(select count(*) from pg_class where relkind in ('r','S','i')) n")).rows[0].n,before=await objects();
const install=()=>db.transaction(t=>t.exec(read('proposed/appointments-v308.sql')));await install();
const ok=n=>console.log('ok  ',n),day=n=>new Date(Date.now()+(7*36e5)+n*864e5).toISOString().slice(0,10);
const q=async(sql,a=[])=>(await db.query('select '+sql+' v',a)).rows[0].v;
const as=async(i,fn,role='authenticated')=>{await db.query("select set_config('test.uid',coalesce((select md5($1)::uuid::text where $1<>''),''),false)",[i?String(i):'']);await db.exec('set role '+role);try{return await fn();}finally{await db.exec('reset role');}};
const no=(p,re)=>assert.rejects(p,re),DENY=/permission denied|NOT_ALLOWED|REQUIRED|NOT_ACTIVE/;
const counts=(i,s='self',o=null)=>as(i,()=>q('public.prb_appt_counts_v308($1,$2)',[s,o])),list=(i,b,s='self',o=null,l=50,f=0)=>as(i,()=>q('public.prb_appt_list_v308($1,$2,$3,$4,$5)',[s,o,b,l,f]));
const tell=(i,ref,d,r,w=null)=>as(i,()=>q('public.prb_appt_tell_v308($1,$2,$3,$4,$5)',['06116',ref,d,r,w]));
let tick=0;const send=(rows,o={})=>as(0,()=>q('public.prb_appt_sync_v308($1)',[{pcucode:'06116',as_of:new Date(Date.now()-6e4+(++tick)).toISOString(),from:day(-20),to:day(30),rows,...o}]),'service_role');
const A=(ref,pid,d,o={})=>({ref,pid,date:day(d),time:'08:30',place:'ศูนย์',kinds:['dm_ht'],status:'booked',...o});

assert.deepEqual(await counts(3),{enabled:false});await no(send([]),/APPT_OFF/);ok('off after installing: no numbers, nothing accepted');
await db.exec("insert into private.prb_appt_kinds_v308 values('dm_ht','นัดเบาหวาน ความดัน',false),('vaccine','วัคซีนเด็ก',true);update private.prb_appt_config_v308 set enabled=true,communities='{a}'");
assert.deepEqual(await counts(3),{enabled:false},'no data yet is not zero');
const base=[A('a1',1,1),A('a2',2,1,{kinds:['vaccine','a4_blood']}),A('a3',1,5),A('a4',3,1),A('a5',4,2),A('a6',5,1),A('a7',6,0,{time:''}),A('a8',2,-3),A('a9',2,-4,{status:'attended'}),A('a10',1,-15),A('a11',9,1),A('a12',777,1),A('a13',1,20),A('a14',2,3,{kinds:['secret_x']})];
assert.deepEqual(await send(base),{sent:14,kept:11,gone:0});ok('only known people of the pilot community are kept');
const v=await counts(3);assert.equal(v.enabled,true);assert.deepEqual([v.today,v.tomorrow,v.week,v.untold,v.late,v.waiting],[0,2,4,4,1,0]);
assert.deepEqual([(await counts(2,'community')).week,(await counts(2)).week,(await counts(2,'volunteer',101)).week,(await counts(1,'all')).week],[7,1,4,7]);
assert.deepEqual(await counts(4),{enabled:false});assert.deepEqual(await counts(5,'community'),{enabled:false});ok('volunteer, chair, chosen volunteer, officer; a community outside the pilot sees nothing');
for(const [i,s,o] of [[3,'self',null],[2,'community',null],[2,'volunteer',103],[1,'all',null]]){const c=await counts(i,s,o);for(const b of ['today','tomorrow','week','late','waiting','untold']){const l=await list(i,b,s,o);assert.equal(l.total,c[b]);assert.equal(l.rows.length,l.total);assert.equal(l.owners.reduce((n,x)=>n+x.total,0),l.total);}}
const pages=[];for(let f=0;f<7;f+=3)pages.push(...(await list(2,'week','community',null,3,f)).rows.map(r=>r.ref));assert.equal(new Set(pages).size,7);ok('every count equals its list; pages do not repeat');
const wk=await list(3,'week');assert.deepEqual(wk.rows.map(r=>[r.ref,r.label]).sort(),[['a1','นัดรับบริการ'],['a14','นัดรับบริการ'],['a2','เจาะเลือด · วัคซีนเด็ก'],['a3','นัดรับบริการ']]);assert.doesNotMatch(JSON.stringify(await list(2,'week','community')),/dm_ht|secret|kind|เบาหวาน/);ok('a kind is named only when the centre allows it; two kinds on one day are one appointment');
await no(counts(0),DENY);await no(counts(6),DENY);await no(counts(2,'volunteer',102),DENY);await no(as(0,()=>q('public.prb_appt_counts_v308()'),'anon'),DENY);
for(const t of ['prb_appts_v308','prb_appt_log_v308','prb_appt_config_v308','prb_appt_kinds_v308'])for(const r of ['authenticated','service_role','anon'])await no(as(3,()=>db.query('select * from private.'+t),r),/permission denied/);
await no(as(1,()=>q("public.prb_appt_sync_v308('{}')")),DENY);await no(as(1,()=>q('public.prb_appt_answers_v308(null)')),DENY);await no(as(1,()=>q("private.prb_appt_mine_v308(1)")),DENY);ok('no direct table; only the sync program may send');
await no(tell(7,'a1',day(1),'told'),DENY);await no(tell(2,'a1',day(1),'told'),DENY);await no(tell(4,'a1',day(1),'told'),DENY);await no(tell(5,'a1',day(1),'told'),DENY);await no(tell(3,'none',day(1),'told'),DENY);await no(tell(3,'a6',day(1),'told'),DENY);
assert.deepEqual((await list(2,'week','community')).rows.filter(r=>r.can_tell).map(r=>r.ref).sort(),['a4','a5']);assert.equal((await tell(2,'a4',day(1),'told')).state,'told');await tell(2,'a5',day(2),'told');await tell(1,'a7',day(0),'unreached');ok('the volunteer of the house answers; the chair only for own houses and houses without a volunteer');
await no(tell(3,'a1',day(2),'told'),/APPT_CHANGED/);await no(tell(3,'a1',day(1),'came'),/APPT_RESULT/);await no(tell(3,'a8',day(-3),'told'),/APPT_RESULT/);await no(tell(3,'a1',day(1),'reset'),/APPT_RESULT/);await no(tell(3,'a1',day(1),'told',day(3)),/APPT_RESULT/);await no(tell(3,'a1',day(1),'change',day(-1)),/APPT_RESULT/);await no(tell(3,'a1',day(1),null),/APPT_RESULT/);ok('wrong date, wrong time for an answer, or no answer is refused');
await tell(3,'a1',day(1),'told');await tell(3,'a2',day(1),'change',day(9));await tell(3,'a8',day(-3),'came');let c=await counts(3);assert.deepEqual([c.week,c.untold,c.week_told,c.week_change,c.late,c.waiting],[4,2,1,1,0,2]);
assert.equal((await list(3,'waiting')).rows.find(r=>r.ref==='a2').want_date,day(9));assert.equal((await db.query("select count(*)::int n from private.prb_appt_log_v308 where action='tell'")).rows[0].n,6);ok('answers change the counts at once and are logged');
const ans=await as(0,()=>q('public.prb_appt_answers_v308(null)'),'service_role');assert.equal(ans.length,6);assert.doesNotMatch(JSON.stringify(ans),/สมมติ|pid/);ok('the main machine gets the answers without names');
await send(base.map(r=>r.ref==='a1'?{...r,time:'10:00'}:r.ref==='a2'?{...r,date:day(6)}:r.ref==='a8'?{...r,status:'attended'}:r));c=await counts(3);assert.deepEqual([c.week,c.untold,c.week_told,c.late,c.waiting],[4,4,0,0,0]);assert.equal((await list(2,'week','community')).rows.find(r=>r.ref==='a4').state,'told');ok('a new date or time has to be told again; the same one keeps its answer');
assert.equal((await send(base.filter(r=>r.ref!=='a3'))).gone,1);assert.ok(!(await list(3,'week')).rows.some(r=>r.ref==='a3'));await no(tell(3,'a3',day(5),'told'),DENY);ok('an appointment taken away in JHCIS leaves the list');
// told before the day, then the day passed
await db.exec(`update private.prb_appts_v308 set appt_date=appt_date-2,told='told',told_at=now()-interval '2 days' where ref='a1'`);assert.ok((await list(3,'late')).rows.some(r=>r.ref==='a1'&&r.state===null));
const asof=(await db.query('select as_of from private.prb_appt_config_v308')).rows[0].as_of;await db.exec("update private.prb_appt_config_v308 set as_of=as_of-interval '1 day'");assert.ok(!(await list(3,'late')).rows.some(r=>r.ref==='a1'),'data from the day itself cannot say who did not come');await db.query('update private.prb_appt_config_v308 set as_of=$1',[asof]);ok('late only when the data was taken after the day; "told" does not hide it');
const h=await as(3,()=>q("public.prb_appt_house_v308(md5('h1')::uuid)"));assert.ok(h.length>=3);assert.ok(h.every(r=>r.can_tell));assert.deepEqual(await as(7,()=>q("public.prb_appt_house_v308(md5('h1')::uuid)")),[]);assert.deepEqual(await as(5,()=>q("public.prb_appt_house_v308(md5('h1')::uuid)")),[]);assert.ok((await as(2,()=>q("public.prb_appt_house_v308(md5('h1')::uuid)"))).every(r=>!r.can_tell));ok('house page follows the same rights');
await tell(1,'a4',day(1),'reset');assert.equal((await list(2,'week','community')).rows.find(r=>r.ref==='a4').state,null);ok('an officer can clear an answer');
await no(send(base,{as_of:new Date(Date.now()-864e5).toISOString()}),/OLDER/);await no(send([A('x',1,1),A('x',1,2)]),/APPT_INPUT/);await no(send([A('x',1,40)]),/APPT_INPUT/);await no(send([A('x',1,1,{status:'?'})]),/APPT_INPUT/);await no(send([A('x y',1,1)]),/check constraint/);await no(send(base,{to:day(200)}),/APPT_INPUT/);
const many=Array.from({length:30},(_,i)=>A('m'+i,1,2));await send([...base,...many]);await no(send(base.slice(0,3)),/TOO_MANY_GONE/);assert.equal((await counts(3)).week>=30,true);assert.ok((await send(base,{force:true})).gone>=30);ok('old, doubled, broken or suspiciously empty data changes nothing');
await no(list(3,'all'),/APPT_BUCKET/);assert.equal((await db.query('select count(*)::int n from public.health_persons where active')).rows[0].n,6);
await db.exec(read('proposed/appointments-v308-rollback.sql'));assert.equal(await objects(),before);await install();ok('undo leaves nothing behind; installing again works');
