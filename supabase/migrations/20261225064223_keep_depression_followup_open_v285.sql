-- Elderly 9 domains: changing the depression answers back to normal no longer cancels the staff follow-up.
-- It stays open with a remark and only staff close it. An open red (self-harm risk) follow-up also keeps its red level.
-- The other eight domains still cancel their follow-up as before. No clinical threshold changes.
do $migration$
declare
  v_def text:=pg_get_functiondef('public.save_elderly9_community_v207(uuid,text,jsonb,text)'::regprocedure);
  v_old text; v_new text;
begin
  v_old:=$q$      priority=excluded.priority,status='open',summary=excluded.summary,completed_at=null,updated_at=now()
    returning id into v_followup_id;$q$;
  v_new:=$q$      priority=case when d='depression' and screening_followups.status in ('open','in_progress') and screening_followups.priority='red' then 'red' else excluded.priority end,
      summary=case when d='depression' and screening_followups.status in ('open','in_progress') and screening_followups.priority='red' then screening_followups.summary else excluded.summary end,
      status='open',completed_at=null,updated_at=now()
    returning id into v_followup_id;$q$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'FOLLOWUP_UPSERT_NOT_FOUND'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old:=$q$  else
    update public.screening_followups
       set status='cancelled'$q$;
  v_new:=$q$  elsif d='depression' then
    update public.screening_followups f
       set summary=f.summary||' · คำตอบถูกแก้เป็นปกติภายหลัง ให้เจ้าหน้าที่ยืนยันก่อนปิดงาน',updated_at=now()
     where f.session_id=s.id and f.followup_type='elderly9' and f.domain_code=d and f.status in ('open','in_progress')
       and position('คำตอบถูกแก้เป็นปกติภายหลัง' in f.summary)=0;
  else
    update public.screening_followups
       set status='cancelled'$q$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'FOLLOWUP_CANCEL_NOT_FOUND'; end if;
  execute replace(v_def,v_old,v_new);
end
$migration$;
