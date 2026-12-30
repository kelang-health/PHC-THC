-- Elderly 9 domains, decided by the health unit on 30 Dec 2026: when a volunteer or staff member assesses depression
-- again and the result is normal, the follow-up closes by itself. Before this, staff had to confirm it first (v285).
-- The first finding stays in the summary; who closed it and when goes to the follow-up, its history and the audit log.
-- Nothing already saved is changed: a follow-up that is open now closes only when somebody assesses again.
-- Undo: supabase/proposed/depression-close-v307-rollback.sql
do $migration$
declare
  v_def text:=pg_get_functiondef('public.save_elderly9_community_v207(uuid,text,jsonb,text)'::regprocedure);
  v_old text:=$q$  elsif d='depression' then
    update public.screening_followups f
       set summary=f.summary||' · คำตอบถูกแก้เป็นปกติภายหลัง ให้เจ้าหน้าที่ยืนยันก่อนปิดงาน',updated_at=now()
     where f.session_id=s.id and f.followup_type='elderly9' and f.domain_code=d and f.status in ('open','in_progress')
       and position('คำตอบถูกแก้เป็นปกติภายหลัง' in f.summary)=0;
$q$;
  v_new text:=$q$  elsif d='depression' then
    with closed as (
      update public.screening_followups f
         set status='done',completed_at=now(),updated_at=now(),updated_by=auth.uid(),
             summary=replace(f.summary,' · คำตอบถูกแก้เป็นปกติภายหลัง ให้เจ้าหน้าที่ยืนยันก่อนปิดงาน',''),
             resolution_note=left(concat_ws(' · ',nullif(btrim(f.resolution_note),''),case private.current_role() when 'user' then 'อสม.' else 'เจ้าหน้าที่' end||'ประเมินซ้ำแล้วปกติ ระบบปิดงาน'),500)
       where f.session_id=s.id and f.followup_type='elderly9' and f.domain_code=d and f.status in ('open','in_progress')
      returning f.id,f.priority
    )
    insert into public.health_audit_log(operator_id,action,entity,entity_id,source_pcucode,source_pid,severity,details)
    select auth.uid(),'UPDATE','screening_followup',c.id::text,s.source_pcucode,s.source_pid,c.priority,
           jsonb_build_object('status','done','by','elderly9_repeat_normal') from closed c;
$q$;
begin
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'DEPRESSION_BRANCH_NOT_FOUND'; end if;
  execute replace(v_def,v_old,v_new);
end
$migration$;
