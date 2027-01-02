-- Made-up people only. Run on a throwaway database with the full structure and the migrations frail_v310 and frail-v311.sql installed. Everything is rolled back.
\set ON_ERROR_STOP on
begin;
create temp table g as select 'ชาย'::text m,'หญิง'::text f;
set local session_replication_role=replica;
insert into auth.users(id,email) select md5('u'||i)::uuid,'u'||i||'@example.invalid' from generate_series(1,5) i;
insert into public.profiles(user_id,display_name,role,community,volunteer_pid,active) values (md5('u1')::uuid,'เจ้าหน้าที่','admin','',null,true),(md5('u2')::uuid,'ประธาน','staff','A',900,true),
 (md5('u3')::uuid,'อสม หนึ่ง','user','A',101,true),(md5('u4')::uuid,'อสม สอง','user','B',102,true),(md5('u5')::uuid,'ปิดบัญชี','user','A',101,false);
insert into public.houses(id,source_pcucode,hcode,house_no,moo,community,volunteer_pid,verification_status,latitude,longitude,house_id_11) values
 (md5('h1')::uuid,'06116','1','11','1','A',101,'verified_jhcis',18.2,99.5,null),(md5('h2')::uuid,'06116','2','12','1','A',101,'verified_jhcis',null,null,null),(md5('h3')::uuid,'06116','3','13','1','A',103,'verified_jhcis',18.2,99.5,null),
 (md5('h4')::uuid,'06116','4','14','2','B',102,'verified_jhcis',18.3,99.5,null),(md5('h5')::uuid,'06116','5','84','6','A',101,'verified_jhcis',18.3,99.5,'52010046170'),(md5('h6')::uuid,'06116','6','16','1','A',101,'verified_jhcis',18.3,99.5,null);
create temp table d as select (now() at time zone 'Asia/Bangkok')::date d;
insert into public.health_persons(source_pcucode,source_pid,house_pcucode,hcode,display_name,gender,birth_date,active,service_population_eligible,jhcis_typelive,adl_group_code,adl_assessed_on)
select '06116',pid,'06116',h,'สมมติ '||pid,g.f,d.d-age::interval,act,act,tl,coalesce(adl,''),case when adl is not null then d.d-ago end from g,d,(values
 (1,'1','5 years',true,1,null,0),(2,'1','4 years 364 days',true,1,null,0),(3,'1','70 years',true,3,null,0),(4,'1','30 years',true,1,null,0),(5,'1','80 years',false,2,null,0),
 (6,'2','60 years',true,1,null,0),(7,'2','40 years',false,2,null,0),(8,'3','69 years',true,1,'1B1282',100),(9,'3','50 years',true,1,'1B1282',400),(10,'4','75 years',true,1,null,0),(11,'5','3 years',true,1,null,0),(12,'6','30 years',true,1,null,0)) v(pid,h,age,act,tl,adl,ago);
set local session_replication_role=origin;
create function pg_temp.be(n int) returns void language sql as $$select set_config('request.jwt.claims',case when n=0 then '' else json_build_object('role','authenticated','sub',md5('u'||n)::uuid)::text end,true),set_config('request.jwt.claim.sub',case when n=0 then '' else md5('u'||n)::uuid::text end,true)$$;
create function pg_temp.no(q text,want text) returns void language plpgsql as $$begin execute q; raise exception 'NOT_REFUSED %',q; exception when others then if sqlerrm not like '%'||want||'%' then raise exception '% -> % (wanted %)',q,sqlerrm,want; end if; raise notice 'ok   refused: %',want; end$$;
create function pg_temp.same(a text,b text,what text) returns void language plpgsql as $$begin if a is distinct from b then raise exception '%: % instead of %',what,a,b; end if; raise notice 'ok   %',what; end$$;
create function pg_temp.n(c text,sc text default 'self') returns text language sql as $$select x->>'people' from jsonb_array_elements(public.prb_frail_counts_v310(sc)->'groups') x where x->>'code'=c$$;
create function pg_temp.ids(c text,sc text default 'self') returns text language sql as $$select coalesce(string_agg(x->>'source_pid',',' order by (x->>'source_pid')::int),'') from jsonb_array_elements(public.prb_frail_list_v310(sc,null,null,c,50,0)->'rows') x$$;
create function pg_temp.save(h text,a text,ok boolean default true) returns text language sql as $$select public.prb_frail_save_v311(md5(h)::uuid,coalesce((select jsonb_agg(jsonb_build_object('pcucode','06116','pid',split_part(x,':',1)::int,'code',split_part(x,':',2),'yes',split_part(x,':',3)::boolean,'due',nullif(split_part(x,':',4),''))) from unnest(string_to_array(nullif(a,''),',')) x),'[]'),ok)->>'waiting'$$;
create function pg_temp.sync(rows text,mins int,force boolean default false,codes text default '["mobility_disab","resp_chronic"]') returns jsonb language sql as $$select public.prb_frail_sync_v310(jsonb_build_object('pcucode','06116','as_of',now()-make_interval(mins=>mins),'force',force,'codes',codes::jsonb,'rows',rows::jsonb))$$;
do $$
declare j jsonb; dd date:=(select d from d);
begin
  perform pg_temp.be(3); j:=public.prb_frail_counts_v310();
  perform pg_temp.same(pg_temp.n('child_under5')||pg_temp.ids('child_under5'),'12','under 5: the fifth birthday ends it; the school is left out');
  perform pg_temp.same(pg_temp.ids('elder70'),'3','70 on the day counts; type 3 counts, type 2 does not');
  perform pg_temp.same(pg_temp.ids('elder60_alone'),'6','alone: another person of type 2 in the register does not count as company');
  perform pg_temp.same(pg_temp.n('resp_chronic'),null,'JHCIS not connected: no number, not zero'); perform pg_temp.same(pg_temp.n('dialysis')||pg_temp.n('pregnant_t3'),null,'nobody was asked yet: no number, not zero');
  perform pg_temp.same(concat_ws('/',j->>'people',j->>'houses',j->>'no_pin',j->>'survey_houses',j->>'survey_done'),'3/2/1/2/0','people and houses once; a house without a pin is counted');
  perform pg_temp.same(pg_temp.ids('all'),'2,3,6','names: own houses only');
  perform pg_temp.same(jsonb_array_length(public.prb_frail_map_v310('self',null))::text||(public.prb_frail_map_v310('self',null)::text like '%สมมติ%'),'2false','pins carry no names');
  perform pg_temp.be(4); perform pg_temp.same(pg_temp.ids('all'),'10','volunteer of B'); perform pg_temp.no(format('select public.prb_frail_form_v310(%L)',md5('h1')::uuid),'HOUSE_OUT_OF_SCOPE');
  perform pg_temp.no(format('select public.prb_frail_save_v310(%L,''[]'',true)',md5('h1')::uuid),'HOUSE_OUT_OF_SCOPE');
  perform pg_temp.be(5); perform pg_temp.no('select public.prb_frail_counts_v310()','PROFILE_NOT_ACTIVE'); perform pg_temp.no(format('select public.prb_frail_form_v310(%L)',md5('h1')::uuid),'AUTH_REQUIRED');
  perform pg_temp.be(0); perform pg_temp.no('select public.prb_frail_counts_v310()','AUTH_REQUIRED');
  perform pg_temp.be(2); perform pg_temp.same(pg_temp.ids('all','community'),'2,3,6','chair: own community; the assessment alone puts nobody in a group');
  perform pg_temp.same(pg_temp.ids('waiting','community'),'8','last assessment of the past year says bedridden: to be checked; an older one is not');
  perform pg_temp.no('select public.prb_frail_decide_v310(''06116'',8,''bedbound'',true)','FRAIL_NOT_ALLOWED');
  -- survey
  perform pg_temp.be(3); perform pg_temp.no('select pg_temp.save(''h2'','''')','FRAIL_UNANSWERED'); perform pg_temp.no('select pg_temp.save(''h2'',''6:elder60_alone:true'',false)','FRAIL_NOT_ASKED');
  perform pg_temp.no('select pg_temp.save(''h1'',''6:dialysis:true'')','FRAIL_INPUT'); perform pg_temp.no('select pg_temp.save(''h1'',''4:child_under5:true'')','FRAIL_INPUT'); perform pg_temp.no('select pg_temp.save(''h1'',''4:elder60_alone:true'')','FRAIL_INPUT');
  perform pg_temp.no('select pg_temp.save(''h1'',''4:resp_chronic:true'')','FRAIL_INPUT'); perform pg_temp.no('select pg_temp.save(''h5'','''')','HOUSE_OUT_OF_SCOPE');
  perform pg_temp.same(pg_temp.save('h2','6:elder60_alone:false'),'0','not alone: no officer needed'); perform pg_temp.same(pg_temp.n('dialysis')||pg_temp.n('pregnant_t3'),'00','one house was asked: now zero means zero'); perform pg_temp.same(pg_temp.n('elder60_alone'),'0','what was heard at the house goes before the register');
  perform pg_temp.save('h2','6:elder60_alone:true'); perform pg_temp.same(pg_temp.n('elder60_alone'),'1','and can be put right');
  perform pg_temp.same(pg_temp.save('h1','4:dialysis:true,4:oxygen:false,3:oxygen:true'),'2','two people wait for an officer'); perform pg_temp.same(pg_temp.n('dialysis'),'0','not counted before the officer');
  perform pg_temp.same(pg_temp.save('h1','4:dialysis:true,3:oxygen:true'),'2','sending the same again changes nothing');
  perform pg_temp.same((select count(*)::text from private.prb_frail_answers_v310 where source_pid in (3,4)),'2','an unticked box writes no false answer about a person');
  perform pg_temp.same(pg_temp.save('h1','4:dialysis:true,3:oxygen:false'),'1','a wrong tick is taken back before the officer saw it');
  j:=public.prb_frail_counts_v310(); perform pg_temp.same((j->>'survey_done')||'/'||(j->>'survey_houses')||'/'||(j->>'waiting'),'2/2/1','progress by house');
  perform pg_temp.save('h6','12:oxygen:true'); perform pg_temp.same(pg_temp.ids('waiting'),'4,12','somebody in a house without a known group can be reported too');
  perform pg_temp.be(1); perform pg_temp.same(pg_temp.ids('waiting'),'4,8,12','officer sees all');
  perform public.prb_frail_decide_v310('06116',4,'dialysis',true); perform public.prb_frail_decide_v310('06116',12,'oxygen',false); perform public.prb_frail_decide_v310('06116',8,'bedbound',true);
  perform pg_temp.same(pg_temp.ids('dialysis')||'|'||pg_temp.ids('oxygen')||'|'||pg_temp.ids('bedbound')||'|'||pg_temp.ids('waiting'),'4||8|','the officer decides, the queue empties');
  perform pg_temp.be(3); perform pg_temp.save('h1','4:dialysis:false'); perform pg_temp.same(pg_temp.ids('dialysis')||'|'||pg_temp.ids('waiting'),'4|4','a later "no" does not drop a confirmed patient by itself');
  perform pg_temp.be(1); perform public.prb_frail_decide_v310('06116',4,'dialysis',false); perform pg_temp.same(pg_temp.ids('dialysis')||'|'||pg_temp.ids('waiting'),'|','the officer closes it');
  perform pg_temp.save('h6','12:oxygen:true'); perform pg_temp.same(pg_temp.ids('oxygen')||'|'||pg_temp.ids('waiting'),'12|','an officer''s own tick counts at once');
  perform pg_temp.same(jsonb_array_length(public.prb_frail_counts_v310('self')->'communities')::text,'2','officer: progress by community'); perform pg_temp.same((public.prb_frail_counts_v310('self',null,'B')->>'people'),'1','one community');
  -- from JHCIS
  perform pg_temp.no('select pg_temp.sync(''[]'',5,false,''["resp_chronic"]'')','FRAIL_GROUP_MISSING'); perform pg_temp.no('select pg_temp.sync(''[{"pid":1,"code":"bedbound"}]'',5)','FRAIL_INPUT');
  perform pg_temp.no(format('select pg_temp.sync(''[{"pid":4,"code":"pregnant_t3","from":"%s","to":"%s"}]'',5)',dd-98,dd),'FRAIL_INPUT');
  j:=pg_temp.sync('[{"pid":9,"code":"resp_chronic"},{"pid":5,"code":"mobility_disab"},{"pid":777,"code":"resp_chronic"}]',5);
  perform pg_temp.same(j::text,'{"gone": 0, "kept": 1, "sent": 3}','people who do not live here or are unknown are not kept');
  perform pg_temp.same(pg_temp.ids('resp_chronic')||'|'||pg_temp.n('mobility_disab'),'9|0','connected and empty = zero');
  perform pg_temp.no('select pg_temp.sync(''[]'',6)','FRAIL_OLDER_THAN_LAST');
  perform pg_temp.be(2); perform pg_temp.same(pg_temp.save('h3','8:bedbound:true,9:resp_chronic:false'),'1','"not so" goes to the officer'); perform pg_temp.same(pg_temp.ids('resp_chronic','community'),'9','still counted until then');
  perform pg_temp.be(1); perform public.prb_frail_decide_v310('06116',9,'resp_chronic',false); perform pg_temp.same(pg_temp.ids('resp_chronic')||pg_temp.ids('waiting'),'','officer agrees: off the list');
  -- pregnancy, from the survey
  perform pg_temp.be(3); perform pg_temp.no('select pg_temp.save(''h1'',''4:pregnant_t3:true'')','FRAIL_INPUT'); perform pg_temp.no(format('select pg_temp.save(''h1'',''4:pregnant_t3:true:%s'')',dd+281),'FRAIL_INPUT'); perform pg_temp.no(format('select pg_temp.save(''h1'',''4:pregnant_t3:true:%s'')',dd-15),'FRAIL_INPUT');
  update public.health_persons set gender=(select m from g) where source_pid=12; perform pg_temp.no(format('select pg_temp.save(''h6'',''12:pregnant_t3:true:%s'')',dd+50),'FRAIL_INPUT'); update public.health_persons set gender=(select f from g) where source_pid=12;
  perform pg_temp.no(format('select public.prb_frail_save_v310(%L,%L,true)',md5('h1')::uuid,jsonb_build_array(jsonb_build_object('pcucode','06116','pid',4,'code','pregnant_t3','yes',true,'due',dd+50))),'FRAIL_INPUT');
  perform pg_temp.same(pg_temp.save('h1','4:pregnant_t3:true:'||(dd+84)),'1','pregnant with a due date: waits for an officer'); perform pg_temp.same(pg_temp.ids('pregnant_t3'),'','not counted before that');
  perform pg_temp.same(public.prb_frail_form_v310(md5('h1')::uuid)->'people'->1->'preg'->>'due',(dd+84)::text,'the form shows the date again');
  perform pg_temp.same((select count(*)::text from private.prb_frail_log_v310 where code='pregnant_t3'),'1','one line in the log'); perform pg_temp.save('h1','4:pregnant_t3:true:'||(dd+84)); perform pg_temp.same((select count(*)::text from private.prb_frail_log_v310 where code='pregnant_t3'),'1','the same again changes nothing');
  perform pg_temp.be(1); perform pg_temp.same((select x->'asks'->0->>'due' from jsonb_array_elements(public.prb_frail_list_v310('all',null,null,'waiting')->'rows') x),(dd+84)::text,'the officer sees the date');
  perform public.prb_frail_decide_v310('06116',4,'pregnant_t3',true); perform pg_temp.same(pg_temp.ids('pregnant_t3')||'|'||pg_temp.ids('waiting'),'4|','week 28, first day: counted');
  update private.prb_frail_answers_v310 set due_on=dd+85,member_due=dd+85 where code='pregnant_t3'; perform pg_temp.same(pg_temp.ids('pregnant_t3')||'|'||pg_temp.n('pregnant_t3'),'|0','a day earlier: known, not counted yet'); perform pg_temp.same(public.prb_frail_form_v310(md5('h1')::uuid)->'people'->1->'preg'->>'says','true','but still shown as pregnant at the house');
  update private.prb_frail_answers_v310 set due_on=dd-14,member_due=dd-14 where code='pregnant_t3'; perform pg_temp.same(pg_temp.ids('pregnant_t3'),'4','day 294: last day');
  update private.prb_frail_answers_v310 set due_on=dd-15,member_due=dd-15 where code='pregnant_t3'; perform pg_temp.same(pg_temp.ids('pregnant_t3')||pg_temp.ids('waiting')||coalesce(public.prb_frail_form_v310(md5('h1')::uuid)->'people'->1->>'preg','-'),'-','after that she leaves the list by herself');
  perform pg_temp.be(3); perform pg_temp.same(pg_temp.save('h1','4:pregnant_t3:true:'||(dd+200)),'1','another pregnancy: asked again');
  perform pg_temp.be(1); perform public.prb_frail_decide_v310('06116',4,'pregnant_t3',true); update private.prb_frail_answers_v310 set due_on=dd+30,member_due=dd+30 where code='pregnant_t3';
  perform pg_temp.be(3); perform pg_temp.same(pg_temp.save('h1','4:pregnant_t3:true:'||(dd+40)),'1','another date goes to the officer'); perform pg_temp.same(pg_temp.save('h1','4:pregnant_t3:false'),'1','so does "delivered"'); perform pg_temp.same(pg_temp.ids('pregnant_t3'),'4','counted until the officer agrees');
  perform pg_temp.be(1); perform public.prb_frail_decide_v310('06116',4,'pregnant_t3',true); perform pg_temp.same(pg_temp.ids('pregnant_t3')||(select member_due-dd from private.prb_frail_answers_v310 where code='pregnant_t3'),'430','officer: still pregnant, the confirmed date stays');
  perform public.prb_frail_decide_v310('06116',4,'pregnant_t3',false); perform pg_temp.same(pg_temp.ids('pregnant_t3')||pg_temp.ids('waiting'),'','officer: not pregnant'); perform pg_temp.no('select public.prb_frail_decide_v310(''06116'',12,''pregnant_t3'',true)','FRAIL_INPUT');
  perform pg_temp.save('h6','12:pregnant_t3:true:'||(dd+10)); perform pg_temp.same(pg_temp.ids('pregnant_t3')||'|'||pg_temp.ids('waiting'),'12|','an officer''s own entry counts at once');
  insert into private.prb_frail_source_v310 select '06116',900+i,'resp_chronic' from generate_series(1,12) i;
  perform pg_temp.no('select pg_temp.sync(''[]'',2)','FRAIL_TOO_MANY_GONE'); perform pg_temp.sync('[]',2,true);
  update private.prb_frail_surveys_v310 set surveyed_at=now()-interval '366 days' where house_id=md5('h2')::uuid; perform pg_temp.be(3);
  perform pg_temp.same(pg_temp.ids('todo'),'6','after a year the house is asked again');
  perform pg_temp.same((select string_agg(distinct action,',' order by action) from private.prb_frail_log_v310),'answer,decide,read_list,survey,sync','everything is written in the log');
  perform pg_temp.same((select count(*)::text from private.prb_frail_log_v310 where detail::text like '%สมมติ%'),'0','no names in the log');
end $$;
select 'ok   nobody without an account may run anything' where not exists(select 1 from pg_proc p where proname like 'prb_frail%' and has_function_privilege('anon',p.oid,'execute')) and not has_function_privilege('authenticated','public.prb_frail_sync_v310(jsonb)','execute') and not has_table_privilege('authenticated','private.prb_frail_answers_v310','select');
rollback;
