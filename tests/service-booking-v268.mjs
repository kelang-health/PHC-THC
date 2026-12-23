// Database rules of service booking, run against the real migration in PGlite. No Cloud access.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
await db.exec(`create schema auth;create schema private;create role anon;create role authenticated;create role service_role;
grant usage on schema private,auth to authenticated,service_role;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table public.profiles(user_id uuid primary key,display_name text,role text,community text,volunteer_pid bigint,active boolean);
insert into public.profiles select md5(i::text)::uuid,n,r,c,v,a from (values
 (1,'แอดมิน','admin','A',null,true),(2,'เจ้าหน้าที่ A','staff','A',900,true),(3,'อสม หนึ่ง','user','A',101,true),
 (4,'อสม สอง','user','B',102,true),(5,'เจ้าหน้าที่ B','staff','B',901,true),(6,'ปิดบัญชี','admin','A',null,false)) x(i,n,r,c,v,a);
create function private.community_key(v text) returns text language sql immutable as $$select lower(btrim(coalesce(v,'')))$$;
create function private.current_role() returns text language sql stable security definer as $$select role from public.profiles where user_id=auth.uid() and active$$;
create function private.current_community() returns text language sql stable security definer as $$select community from public.profiles where user_id=auth.uid() and active$$;
create function private.current_volunteer_pid() returns bigint language sql stable security definer as $$select volunteer_pid from public.profiles where user_id=auth.uid() and active$$;
create table public.houses(source_pcucode text,hcode text,house_no text,moo text,community text,volunteer_pid bigint,superseded_by uuid,verification_status text default 'verified_jhcis');
create table public.health_persons(source_pcucode text,source_pid bigint,house_pcucode text,hcode text,display_name text,birth_date date,active boolean default true);
create table public.health_person_residence_status(source_pcucode text,source_pid bigint,service_target_active boolean);
insert into public.houses values('06116','1','10','1','A',101),('06116','2','20','1','A',101),('06116','3','30','2','B',102);
insert into public.health_persons select '06116',i,'06116',h,'คน '||i,'1965-01-01' from (values(1,'1'),(2,'1'),(3,'1'),(4,'2'),(5,'2'),(6,'3'),(7,'3'),(8,'1')) x(i,h);
insert into public.health_person_residence_status values('06116',8,false);`);
const dir=new URL('../supabase/migrations/',import.meta.url);
for(const name of ['_service_booking_v268.sql','_service_booking_person_first_v270.sql','_service_booking_appointments_v272.sql'])await db.exec(fs.readFileSync(new URL(fs.readdirSync(dir).find(f=>f.endsWith(name)),dir),'utf8'));
const as=async(i,fn)=>{await db.query("select set_config('test.uid',$1,false)",[i?(await db.query('select md5($1)::uuid::text u',[String(i)])).rows[0].u:'']);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}};
const call=async(sql,args=[])=>(await db.query('select public.'+sql+' v',args)).rows[0].v;
const day=n=>new Date(Date.now()+7*36e5+n*864e5).toISOString().slice(0,10);
const round=(id,over={})=>({id,source_pcucode:'06116',service_key:'fit',service_name:'FIT',title:'รอบ',service_date:day(5),start_time:'08:30',end_time:'12:00',place:'รพ.สต.',capacity:10,community:'',closes_on:day(4),contact:'',open:true,eligible:[1,2,3,4,6,7,8,999],confirm:[5],...over});
const sync=r=>call('svc_booking_sync_v268($1)',[JSON.stringify(r)]);
const level=i=>as(i,()=>call('svc_booking_level_v268()'));
const set=(scope,l,i=1)=>as(i,()=>call('svc_booking_access_set_v268($1,$2)',[scope,l]));
const books=(i,pid,phone,rs,o=null)=>as(i,()=>call('svc_booking_book_v270($1,$2,$3,$4)',[pid,phone,rs,o]));
const book=async(i,pid,phone,r=1,o=null)=>(await books(i,pid,phone,[r],o))[0];
const find=(i,q)=>as(i,()=>call('svc_booking_find_v270($1)',[q]));
const status=(i,id,s,n=null)=>as(i,()=>call('svc_booking_status_v268($1,$2,$3)',[id,s,n]));
const appoint=list=>call('svc_booking_appoint_v272($1)',[JSON.stringify(list)]);
const told=(i,id,v)=>as(i,()=>call('svc_booking_told_v272($1,$2)',[id,v]));
const home=i=>as(i,()=>call('svc_booking_home_v272()'));
const check=async(label,fn)=>{await fn();console.log('PASS',label);};

await check('privileges: no direct table access, sync only for service role',async()=>{
 const {rows}=await db.query(`select p.proname,has_function_privilege('anon',p.oid,'execute') a,has_function_privilege('authenticated',p.oid,'execute') u,has_function_privilege('service_role',p.oid,'execute') s
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname ~ '^svc.*v2(68|70|72)$'`);
 assert.equal(rows.length,16);assert(rows.every(r=>!r.a));
 for(const r of rows){const local=/_(sync|export|appoint)_/.test(r.proname),pub=r.proname.startsWith('svc_booking');assert.deepEqual([r.u,r.s],[pub&&!local,pub&&local],r.proname);}
 for(const t of ['svc_bookings_v268','svc_services_v270'])await as(1,()=>assert.rejects(db.query('select * from private.'+t),{code:'42501'}));
});
await check('hidden from everyone but admin until switched on and granted',async()=>{
 assert.deepEqual(await sync(round(1)),{targets:8,bookings:0}); // 999 is not on Cloud
 assert.deepEqual([await level(0),await level(1),await level(2),await level(3),await level(6)],[0,3,0,0,0]);
 await set('role:user',2);assert.equal(await level(3),0);
 await set('switch',1);assert.deepEqual([await level(3),await level(4),await level(2)],[2,2,0]);
 await assert.rejects(set('switch',0,2),{code:'42501'});await assert.rejects(set('role:user',3),{code:'22023'});
 await assert.rejects(set('switch',null),{code:'22023'});await assert.rejects(set('nonsense',1),{code:'22023'});
});
await check('admin decides which services are offered; an unlisted one cannot be booked either',async()=>{
 assert.deepEqual((await find(3,'')).rounds,[]);assert.equal((await find(1,'')).matched,0);await assert.rejects(book(3,1,'0811111111'),/ปิดรับ/);
 await assert.rejects(set('service:fit',1,2),{code:'42501'});await assert.rejects(set('service:none',1),{code:'22023'});await assert.rejects(set('service:fit',null),{code:'22023'});
 await set('service:fit',1);assert.equal((await find(3,'')).rounds.length,1);
 const s=(await as(1,()=>call("svc_booking_access_v268('')"))).services;assert.deepEqual(s.map(x=>[x.key,x.enabled,x.rounds]),[['fit',true,1],['hpv',false,0],['hepatitis',false,0],['flu',false,0]]);
 for(const k of ['hpv','hepatitis','flu'])await set('service:'+k,1);
});
await check('person beats community, community beats role, null returns to the wider rule',async()=>{
 const u3='person:'+(await db.query("select md5('3')::uuid::text u")).rows[0].u;
 await set('community:user:a',0);assert.deepEqual([await level(3),await level(4)],[0,2]);
 await set(u3,1);assert.equal(await level(3),1);await assert.rejects(book(3,1,'0811111111'),{code:'42501'});
 await set(u3,null);await set('community:user:a',null);assert.equal(await level(3),2);
 await set('role:staff',3);assert.equal(await level(2),3);
});
await check('each role sees only its own people; moved-away person left out',async()=>{
 const list=async i=>(await find(i,'')).items.map(x=>x.pid).sort();
 assert.deepEqual(await list(3),[1,2,3,4,5]);assert.deepEqual(await list(4),[6,7]);assert.deepEqual(await list(5),[6,7]);assert.equal((await list(1)).length,7);
 const r=await find(3,null);assert.deepEqual([r.rounds.length,r.rounds[0].free,r.items.length],[1,10,0]);
 assert.deepEqual((await find(3,'20')).items.map(x=>x.pid),[4,5]);assert.equal((await find(3,'คน 6')).matched,0);
 await assert.rejects(book(3,6,'0811111111'),{code:'42501'});await assert.rejects(book(3,8,'0811111111'),{code:'42501'});
});
await check('one phone: two people of the same house, staff may approve more with a reason',async()=>{
 await assert.rejects(book(3,1,'12345'),{code:'22023'});
 assert.equal((await book(3,1,'081-111-1111')).status,'booked');await assert.rejects(book(3,1,'0822222222'),/มีคิว/);
 await assert.rejects(book(3,4,'0811111111'),/ต่างบ้าน/);
 await book(3,2,'0811111111');await assert.rejects(book(3,3,'0811111111'),/ครบ 2 คน/);
 await assert.rejects(book(3,3,'0811111111',1,'ไม่มีโทรศัพท์'),{code:'42501'});
 await book(2,3,'0811111111',1,'ครอบครัวเดียวกัน');
});
await check('needs-confirm target waits for staff; volunteers cannot confirm',async()=>{
 const b=await book(3,5,'0833333333');assert.equal(b.status,'pending');
 await assert.rejects(status(3,b.id,'confirmed'),{code:'42501'});await assert.rejects(status(5,b.id,'confirmed'),{code:'42501'});
 await assert.rejects(status(2,b.id,'rejected'),{code:'22023'});await assert.rejects(status(2,b.id,'attended'),{code:'22023'});for(const i of [2,3])await assert.rejects(status(i,b.id,null),{code:'22023'});
 assert.equal(await status(2,b.id,'confirmed'),'confirmed');
 assert.equal(await status(3,b.id,'cancelled'),'cancelled');assert.equal((await book(3,5,'0833333333')).status,'pending');
});
await check('phones show only to the person who booked and to staff',async()=>{
 const own=await as(3,()=>call('svc_booking_list_v268(null)')),b3=own.find(x=>x.pid===3);
 assert.equal(own.find(x=>x.pid===1).phone,'0811111111');assert.equal(b3.phone,null);
 assert((await as(2,()=>call('svc_booking_list_v268(1)'))).find(x=>x.pid===3).phone);assert.equal((await as(4,()=>call('svc_booking_list_v268(null)'))).length,0);
});
await check('appointments: sent from Local, told by the volunteer, told again when changed',async()=>{
 const list=async i=>as(i,()=>call('svc_booking_list_v268(null)')),b=(await list(2)).find(x=>x.pid===3),at={id:b.id,status:'confirmed',date:day(7),time:'08:30',place:'รพ.สต.'};
 await assert.rejects(told(3,b.id,'ok'),{code:'22023'});assert.deepEqual(await home(3),{level:2,todo:0});assert.deepEqual(await home(6),{level:0,todo:0});
 for(const bad of [{...at,date:day(-1)},{...at,time:null},{...at,status:'attended'},{id:b.id,status:'rejected'},{...at,time:'25:00'}])await assert.rejects(appoint([bad]));
 await assert.rejects(appoint([]),{code:'22023'});
 assert.deepEqual(await appoint([at]),[{id:b.id,applied:true,status:'confirmed',told:null}]);
 const mine=(await list(3)).find(x=>x.pid===3);assert.deepEqual([mine.appt_date,mine.appt_time,mine.appt_place,mine.phone],[day(7),'08:30','รพ.สต.','0811111111']);
 assert.deepEqual([(await home(3)).todo,(await home(4)).todo,(await home(1)).todo],[1,0,0]);
 await assert.rejects(told(4,b.id,'ok'),{code:'42501'});await assert.rejects(told(3,b.id,null),{code:'22023'});
 await told(3,b.id,'unreached');assert.equal((await home(3)).todo,1);await told(3,b.id,'change');assert.equal((await home(3)).todo,0);
 assert.equal((await appoint([at]))[0].told,'change');assert.equal((await appoint([{...at,date:day(8)}]))[0].told,null);assert.equal((await home(3)).todo,1);
 await told(3,b.id,'ok');assert.deepEqual((await call('svc_booking_export_v268(1)')).filter(x=>x.told).map(x=>[x.pid,x.told,x.told_by]),[[3,'ok','อสม หนึ่ง']]);
 assert.equal((await appoint([{id:b.id,status:'rejected',note:'ใช้สิทธิแล้ว'}]))[0].status,'rejected');assert.equal((await appoint([at]))[0].status,'confirmed');
 const c=(await list(2)).find(x=>x.status==='cancelled');assert.deepEqual(await appoint([{...at,id:c.id},{...at,id:'00000000-0000-0000-0000-000000000000'}]).then(o=>o.map(x=>x.applied)),[false,false]);
});
await check('one step books several services; the phone counts people, over every round; all or nothing',async()=>{
 await sync(round(11,{service_key:'hpv',eligible:[1,4],confirm:[]}));await sync(round(12,{service_key:'hepatitis',eligible:[1,4,6,7],confirm:[]}));
 const o=await books(3,4,'0855555555',[11,12]);assert.deepEqual(o.map(x=>[x.round,x.status,x.free]),[[11,'booked',9],[12,'booked',9]]);
 const p=(await find(3,'คน 4')).items[0].services;assert.deepEqual(p.map(x=>[x.round,x.status]).sort(),[[1,null],[11,'booked'],[12,'booked']]);
 await books(3,1,'0811111111',[11]); // same person, same phone: still two people of house 10
 await assert.rejects(book(4,6,'0855555555',12),/ต่างบ้าน/);
 const n=async()=>(await db.query('select count(*)::int n from private.svc_bookings_v268')).rows[0].n,before=await n();
 await assert.rejects(books(4,6,'0866666666',[12,11]),{code:'42501'});assert.equal(await n(),before);
 for(const bad of [[],[12,12],[12,null],[99]])await assert.rejects(books(4,6,'0866666666',bad),{code:'22023'});
 await set('service:hepatitis',0);await assert.rejects(book(4,6,'0866666666',12),/ปิดรับ/);assert.deepEqual((await find(3,'คน 4')).items[0].services.length,2);await set('service:hepatitis',1);
 for(const id of [11,12])for(const b of await call('svc_booking_export_v268('+id+')'))await status(1,b.id,'cancelled');await sync(round(11,{service_key:'hpv',open:false}));await sync(round(12,{service_key:'hepatitis',open:false}));
});
await check('capacity, resend guards, one queue per service, closing',async()=>{
 await assert.rejects(sync(round(1,{capacity:3})),/CAPACITY/);await assert.rejects(sync(round(1,{service_date:day(9)})),/ROUND_HAS/);
 await sync(round(1,{capacity:4}));await assert.rejects(book(4,6,'0844444444'),/เต็ม/);
 await sync(round(2));await assert.rejects(book(3,1,'0811111111',2),/มีคิว/);
 await sync(round(1,{open:false}));await assert.rejects(book(4,6,'0844444444'),/ปิดรับ/);
 assert.equal((await db.query('select count(*)::int n from private.svc_targets_v268 where round_id=1')).rows[0].n,0);
 assert.equal((await call('svc_booking_export_v268(1)')).length,5);
 await sync(round(3,{service_key:'hpv',closes_on:day(-1)}));await assert.rejects(book(4,6,'0844444444',3),/ปิดรับ/);
});
await check('service day: staff records attendance, volunteer can no longer cancel; old phones dropped',async()=>{
 await sync(round(4,{service_key:'flu',service_date:day(0),closes_on:day(0)}));
 const b=await book(4,6,'0844444444',4);await appoint([{id:b.id,status:'confirmed',date:day(0),time:'09:00',place:'รพ.สต.'}]);await assert.rejects(status(4,b.id,'cancelled'),{code:'42501'});
 await status(5,b.id,'attended');await status(5,b.id,'no_show');await status(5,b.id,'attended');await assert.rejects(book(4,6,'0844444444',4),/มีคิว/);
 await db.query('update private.svc_rounds_v268 set service_date=$1 where id=4',[day(-91)]);await sync(round(6,{service_key:'y'}));assert.equal((await db.query('select phone from private.svc_bookings_v268 where round_id=4')).rows[0].phone,'0844444444');await db.query('update private.svc_bookings_v268 set appt_date=$1 where round_id=4',[day(-91)]);await sync(round(5,{service_key:'x'}));
 assert.equal((await db.query('select phone from private.svc_bookings_v268 where round_id=4')).rows[0].phone,null);
});
await check('switch off hides everything at once',async()=>{
 await set('switch',0);assert.deepEqual([await level(2),await level(3),await level(1)],[0,0,3]);
 await assert.rejects(as(3,()=>call('svc_booking_list_v268(null)')),{code:'42501'});
});
