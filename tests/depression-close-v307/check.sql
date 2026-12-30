-- Made-up people only (tests/hdc-target-v306/people.sql). Run on a throwaway database.
\set ON_ERROR_STOP on
begin;
create function pg_temp.be(n int) returns void language sql as $$select set_config('request.jwt.claims',json_build_object('role','authenticated','sub','00000000-0000-4000-8000-00000000000'||n)::text,false),set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000000'||n,false)$$;
create function pg_temp.sid() returns uuid language sql as $$select id from public.screening_sessions where source_pid=12 and route='elderly_60_plus' limit 1$$;
update public.screening_sessions set ncd_status='not_required',ncd_screening_id=null where source_pid=12;
update public.health_persons set hcode='1' where source_pid=12;
create function pg_temp.ans(q1 bool,q3 bool,d text default 'depression') returns jsonb language sql as $$select public.save_elderly9_community_v207(pg_temp.sid(),d,case d when 'depression' then jsonb_build_object('q1',q1,'q2',false,'q3',q3) else jsonb_build_object('vision_problem',q1) end,'')$$;
create function pg_temp.fu(d text default 'depression') returns text language sql as $$select status||'/'||priority||'/'||resolution_note||'/'||(completed_at is not null)||'/'||coalesce(right(updated_by::text,1),'-') from public.screening_followups where session_id=pg_temp.sid() and domain_code=d$$;
do $$
declare r int; q3 bool; got text; who text; n int;
begin
  foreach r in array array[3,2,1] loop                 -- volunteer, staff, admin
    who:=case r when 3 then 'อสม.' else 'เจ้าหน้าที่' end;
    foreach q3 in array array[false,true] loop         -- watch, urgent
      delete from public.screening_followups where session_id=pg_temp.sid();
      perform pg_temp.be(3); perform pg_temp.ans(true,q3);
      got:=pg_temp.fu(); if got not like 'open/'||(case when q3 then 'red' else 'orange' end)||'//false/%' then raise exception 'open %',got; end if;
      perform pg_temp.be(r); perform pg_temp.ans(false,false);
      got:=pg_temp.fu(); if got<>'done/'||(case when q3 then 'red' else 'orange' end)||'/'||who||'ประเมินซ้ำแล้วปกติ ระบบปิดงาน/true/'||r then raise exception 'closed % % %',r,q3,got; end if;
      select count(*) into n from public.health_audit_log where entity='screening_followup' and details->>'by'='elderly9_repeat_normal'; if n<>1 then raise exception 'audit %',n; end if;
      select count(*) into n from private.prb_followup_log_v294 l join public.screening_followups f on f.id=l.followup_id where f.session_id=pg_temp.sid() and l.new_status='done' and right(l.actor::text,1)=r::text; if n<>1 then raise exception 'history %',n; end if;
      perform pg_temp.ans(false,false); if pg_temp.fu()<>got then raise exception 'second normal changed it'; end if;
      perform pg_temp.ans(true,true); if pg_temp.fu() not like 'open/red/%/false/%' then raise exception 'reopen %',pg_temp.fu(); end if;
      perform pg_temp.ans(true,false); if pg_temp.fu() not like 'open/red/%' then raise exception 'urgent lost %',pg_temp.fu(); end if;
      delete from public.health_audit_log where details->>'by'='elderly9_repeat_normal';
    end loop;
  end loop;
  -- One that already carries the old remark and a staff note.
  update public.screening_followups set status='in_progress',resolution_note='โทรแล้ว',summary='เดิม · คำตอบถูกแก้เป็นปกติภายหลัง ให้เจ้าหน้าที่ยืนยันก่อนปิดงาน' where session_id=pg_temp.sid() and domain_code='depression';
  perform pg_temp.be(3); perform pg_temp.ans(false,false);
  select summary||'|'||status||'|'||resolution_note into got from public.screening_followups where session_id=pg_temp.sid() and domain_code='depression';
  if got<>'เดิม|done|โทรแล้ว · อสม.ประเมินซ้ำแล้วปกติ ระบบปิดงาน' then raise exception 'old remark %',got; end if;
  -- The other domains as before.
  perform pg_temp.ans(true,null,'vision'); perform pg_temp.ans(false,null,'vision');
  if pg_temp.fu('vision') not like 'cancelled/orange/%' then raise exception 'vision %',pg_temp.fu('vision'); end if;
  -- Somebody without rights to this house.
  update public.health_persons set hcode='2' where source_pid=12;
  begin perform pg_temp.ans(false,false); raise exception 'NOT_REFUSED'; exception when others then if sqlerrm<>'SESSION_OUT_OF_SCOPE' then raise; end if; end;
  raise notice 'ok depression close';
end $$;
rollback;
