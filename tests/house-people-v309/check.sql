-- Made-up people only. Run on a throwaway database with the full structure and house-people-v309.sql installed. Everything is rolled back.
\set ON_ERROR_STOP on
begin;
-- The throwaway copy may hold garbled Thai: the two words for gender are taken from its own rule.
create temp table g as select (regexp_match(d,'''([^'']+)'''))[1] m,(regexp_match(d,'''[^'']+''[^'']+''([^'']+)'''))[1] f from (select pg_get_constraintdef(oid) d from pg_constraint where conname='health_persons_gender_check') x;
set local session_replication_role=replica;
insert into auth.users(id,email) select md5('u'||i)::uuid,'u'||i||'@example.invalid' from generate_series(1,5) i;
insert into public.profiles(user_id,display_name,role,community,volunteer_pid,active) values (md5('u1')::uuid,'เจ้าหน้าที่','admin','',null,true),(md5('u2')::uuid,'ประธาน','staff','A',900,true),
 (md5('u3')::uuid,'อสม หนึ่ง','user','A',101,true),(md5('u4')::uuid,'อสม สอง','user','B',102,true),(md5('u5')::uuid,'อสม สาม','user','A',103,true);
insert into public.houses(id,source_pcucode,hcode,house_no,moo,community,volunteer_pid,verification_status) values (md5('h1')::uuid,'06116','1','11','1','A',101,'verified_jhcis'),(md5('h4')::uuid,'06116','4','14','2','B',102,'verified_jhcis');
insert into public.health_persons(source_pcucode,source_pid,house_pcucode,hcode,display_name,gender,birth_date,active,service_population_eligible,jhcis_typelive) values
 ('06116',1,'06116','1','สมมติ อยู่จริง',(select f from g),current_date-interval '45 years',true,true,1),('06116',2,'06116','1','สมมติ ไกล',(select m from g),current_date-interval '50 years',false,false,2),
 ('06116',3,'06116','1','สมมติ ย่าไกล',(select f from g),current_date-interval '70 years',false,false,2),('06116',4,'06116','1','สมมติ หนูไกล',(select m from g),current_date-interval '30 months',false,false,4),
 ('06116',5,'06116','1','สมมติ ปิดทะเบียน',(select m from g),current_date-interval '80 years',false,false,1),('06116',6,'06116','4','สมมติ ไกล บี',(select m from g),current_date-interval '40 years',false,false,2),
 ('06116',7,'06116','1','สมมติ ตัดออก',(select m from g),current_date-interval '40 years',false,false,2);
insert into public.health_person_residence_status(source_pcucode,source_pid,house_pcucode,hcode,field_status,registration_status,review_state,service_target_active,reported_by) values('06116',7,'06116','1','living_elsewhere','registered_here','confirmed',false,md5('u1')::uuid);
update public.health_screening_target_groups_v2026 set enabled=true where route='child_0_5';
insert into private.svc_config_v268 default values on conflict do nothing; update private.svc_config_v268 set enabled=true;
delete from private.svc_targets_v268; delete from private.svc_bookings_v268; delete from private.svc_rounds_v268;
insert into private.svc_services_v270(service_key,name,position,enabled) values('t_flu','ทดสอบวัคซีน',90,true),('t_eye','ทดสอบตา',91,true) on conflict(service_key) do nothing;
insert into private.svc_rounds_v268(id,source_pcucode,service_key,service_name,title,service_date,start_time,end_time,place,capacity,community,closes_on,open) values
 (9001,'06116','t_flu','ทดสอบวัคซีน','x',current_date+20,'08:00','12:00','ศูนย์',5,null,current_date+10,true),(9002,'06116','t_eye','ทดสอบตา','x',current_date+20,'08:00','12:00','ศูนย์',5,'B',current_date+10,true);
insert into private.svc_access_v268(scope,level,updated_by) values('role:user',2,md5('u1')::uuid),('role:staff',2,md5('u1')::uuid) on conflict(scope) do update set level=2;
set local session_replication_role=origin;
create function pg_temp.be(n int) returns void language sql as $$select set_config('request.jwt.claims',case when n=0 then '' else json_build_object('role','authenticated','sub',md5('u'||n)::uuid)::text end,true),set_config('request.jwt.claim.sub',case when n=0 then '' else md5('u'||n)::uuid::text end,true)$$;
create function pg_temp.no(q text,want text) returns void language plpgsql as $$begin execute q; raise exception 'NOT_REFUSED %',q; exception when others then if sqlerrm not like '%'||want||'%' then raise exception '% -> % (wanted %)',q,sqlerrm,want; end if; end$$;
create function pg_temp.names(j jsonb) returns text language sql as $$select string_agg(x->>'source_pid',',' order by (x->>'source_pid')::int) from jsonb_array_elements(j->'rows') x$$;
create function pg_temp.conf(pid int,ok boolean default true) returns jsonb language sql as $$select public.prb_resident_confirm_v309('06116',pid,ok)$$;
create function pg_temp.same(a text,b text,what text) returns void language plpgsql as $$begin if a is distinct from b then raise exception '%: % instead of %',what,a,b; end if; raise notice 'ok   %',what; end$$;
do $$
declare j jsonb; n uuid;
begin
  perform pg_temp.be(3); j:=public.prb_away_people_v309(md5('h1')::uuid);
  perform pg_temp.same(pg_temp.names(j)||'/'||(j->>'unclear'),'2,3,4,7/1','volunteer sees the hidden people of an own house; a closed record is a number without a name');
  perform pg_temp.same((select string_agg((x->>'excluded')||(x->>'confirmed'),',' order by (x->>'source_pid')::int) from jsonb_array_elements(j->'rows') x),'falsefalse,falsefalse,falsefalse,truefalse','nobody is confirmed at the start');
  perform pg_temp.no(format('select public.prb_away_people_v309(%L)',md5('h4')::uuid),'HOUSE_OUT_OF_SCOPE');
  perform pg_temp.same(pg_temp.names(public.prb_away_people_v309(null,'ไกล')),'2,3,4','a search stays in own houses');
  perform pg_temp.same((public.prb_away_people_v309(null,'ก')->>'total')||(public.prb_away_people_v309(null,'')->>'total'),'00','one letter lists nobody');
  perform pg_temp.be(2); perform pg_temp.same(pg_temp.names(public.prb_away_people_v309(null,'ไกล')),'2,3,4','chair: own community');
  perform pg_temp.be(1); perform pg_temp.same(pg_temp.names(public.prb_away_people_v309(null,'ไกล')),'2,3,4,6','officer: all');
  perform pg_temp.be(4); perform pg_temp.same(pg_temp.names(public.prb_away_people_v309(null,'ไกล')),'6','other volunteer: own only');
  perform pg_temp.no('select pg_temp.conf(2)','RESIDENT_NOT_ALLOWED'); perform pg_temp.be(5); perform pg_temp.no('select pg_temp.conf(2)','RESIDENT_NOT_ALLOWED');
  perform pg_temp.be(0); perform pg_temp.no('select public.prb_away_people_v309(null,''ไกล'')','AUTH_REQUIRED'); perform pg_temp.no('select pg_temp.conf(2)','RESIDENT_NOT_ALLOWED');

  perform pg_temp.be(3);
  perform pg_temp.no('select public.screening_plan_for_person_v2023(''06116'',2)','PERSON_NOT_FOUND'); perform pg_temp.no('select public.svc_booking_book_v270(2,''0812345678'',array[9001])','ไม่พบบุคคลนี้');
  perform pg_temp.no('select pg_temp.conf(2,false)','RESIDENT_6_MONTHS'); perform pg_temp.no('select pg_temp.conf(2,null)','RESIDENT_6_MONTHS'); perform pg_temp.no('select pg_temp.conf(7)','RESIDENT_EXCLUDED'); perform pg_temp.no('select pg_temp.conf(1)','RESIDENT_NOT_ALLOWED'); perform pg_temp.no('select pg_temp.conf(5)','RESIDENT_NOT_ALLOWED');
  raise notice 'ok   no booking and no screening before the confirmation; only for the people it is meant for';
  j:=public.svc_booking_away_v309('ไกล'); perform pg_temp.same((select string_agg((x->>'pid')||':'||jsonb_array_length(x->'services'),',' order by (x->>'pid')::int) from jsonb_array_elements(j->'items') x),'2:1,3:1,4:1','booking search: the open rounds of their own community');
  perform pg_temp.conf(2); perform pg_temp.conf(2); perform pg_temp.conf(3); perform pg_temp.conf(4);
  perform pg_temp.same((select review_state||field_status||service_target_active::text||(select count(*) from public.health_person_residence_events where source_pid=2) from public.health_person_residence_status where source_pid=2),'pendingpresenttrue1','confirmed once, and waiting in the officers'' list');

  j:=public.svc_booking_book_v270(2,'0812345678',array[9001]); perform pg_temp.same(j->0->>'status','pending','the booking waits for an officer');
  perform pg_temp.no('select public.svc_booking_book_v270(2,''0812345678'',array[9001])','มีคิวบริการนี้อยู่แล้ว'); perform pg_temp.no('select public.svc_booking_book_v270(2,''0812345678'',array[9002])','ไม่พบบุคคลนี้'); perform pg_temp.no('select public.svc_booking_book_v270(1,''0812345678'',array[9001])','ไม่พบบุคคลนี้');
  perform pg_temp.same((select string_agg(x->>'pid',',') from jsonb_array_elements(public.svc_booking_list_v268(null)) x),'2','it is in the booking list');
  perform pg_temp.same((select x->'services'->0->>'status' from jsonb_array_elements(public.svc_booking_away_v309('ไกล')->'items') x where x->>'pid'='2'),'pending','and shown in the search');
  perform pg_temp.no('select public.prb_resident_undo_v309(''06116'',2)','RESIDENT_HAS_BOOKING');

  n:=(public.save_health_ncd_screening_v3('06116',2,current_date,70,170,80,118,76,95,'fasting',false,'ไม่สูบ','ไม่ดื่ม','1-2 ครั้ง/สัปดาห์',null,gen_random_uuid(),null,null)).id;
  raise notice 'ok   diabetes and blood pressure form is saved';
end $$;
do $$
declare j jsonb; s uuid;
begin
  perform pg_temp.be(3);
  j:=public.start_age_screening_v190('06116',4,current_date); perform pg_temp.same(j->>'route','child_0_5','a child gets the form of the age'); s:=(j->>'session_id')::uuid; perform public.save_growth_screening_v190(s,13,90); raise notice 'ok   growth is saved';
  j:=public.start_age_screening_v190('06116',3,current_date); perform pg_temp.same(j->>'route','elderly_60_plus','an older person gets the form of the age');
  perform public.save_health_ncd_screening_v3('06116',3,current_date,60,155,75,118,76,95,'fasting',false,'ไม่สูบ','ไม่ดื่ม','1-2 ครั้ง/สัปดาห์',null,gen_random_uuid(),null,null);
  s:=(public.start_age_screening_v190('06116',3,current_date)->>'session_id')::uuid; perform public.save_elderly9_community_v207(s,'vision',jsonb_build_object('q1',false,'q2',false,'q3',false)); raise notice 'ok   the 9 domains are saved';
  perform pg_temp.be(4); perform pg_temp.no('select public.screening_plan_for_person_v2023(''06116'',2)','PERSON_OUT_OF_SCOPE'); perform pg_temp.be(5); perform pg_temp.no('select public.start_age_screening_v190(''06116'',2)','PERSON_OUT_OF_SCOPE'); raise notice 'ok   another volunteer stays out after the confirmation';
  perform pg_temp.be(4); perform pg_temp.no('select public.prb_resident_undo_v309(''06116'',3)','RESIDENT_NOT_ALLOWED');
  perform pg_temp.be(3); perform public.prb_resident_undo_v309('06116',3); perform pg_temp.no('select public.screening_plan_for_person_v2023(''06116'',3)','PERSON_NOT_FOUND');
  perform pg_temp.same((select count(*)::text from public.health_ncd_screenings where source_pid=3),'1','taking it back closes the gate and keeps what was saved');
  perform pg_temp.same((select review_state from public.health_person_residence_status where source_pid=3),'none','and leaves the officers'' list');
  perform pg_temp.be(1); perform pg_temp.same((select string_agg(source_pid::text,',' order by source_pid) from public.person_residence_review_queue_v2043()),'2,4','the officers'' existing list shows them');
  perform public.review_person_residence_v1841('06116',4,'exclude',''); perform pg_temp.be(3); perform pg_temp.no('select public.screening_plan_for_person_v2023(''06116'',4)','PERSON_NOT_FOUND'); perform pg_temp.no('select pg_temp.conf(4)','RESIDENT_EXCLUDED'); raise notice 'ok   the officer''s "no" closes it and cannot be confirmed again';
  perform pg_temp.be(1); perform pg_temp.same((select string_agg(x->>'target_count',',' order by x->>'hcode') from jsonb_array_elements(private.house_groups_v2225()) x),'1,0','the number of targets did not move');
  perform pg_temp.same((select string_agg(source_pid::text,',') from public.health_person_worklist),'1','nor did the list the reports read');
  update public.health_persons set active=true,jhcis_typelive=1,service_population_eligible=true where source_pid=2; perform pg_temp.be(3);
  perform pg_temp.same(pg_temp.names(public.prb_away_people_v309(md5('h1')::uuid)),'3,4,7','once JHCIS is put right the person is an ordinary member'); perform public.screening_plan_for_person_v2023('06116',2);
end $$;
set local role authenticated;
select pg_temp.no('select * from private.prb_residents_v309','permission denied'),pg_temp.no('select * from private.prb_away_v309()','permission denied');
set local role anon; select pg_temp.no('select public.prb_away_people_v309(null,''ไกล'')','permission denied'); reset role;
rollback;
