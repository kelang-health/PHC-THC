-- Finished and pending work per volunteer and per job, for the volunteer table on the Work page.
-- Admin: every community. Community leader (staff): their own community. Volunteers: refused.
-- Child jobs use the same field rule as child_report_summary_v243. Read only; no citizen data is returned.
create function public.field_volunteer_tasks_v289() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_role text; v_community text; v_scope text; v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select p.role,p.community into v_role,v_community from public.profiles p
  where p.user_id=auth.uid() and p.active=true limit 1;
  if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;
  if v_role='admin' then v_scope:='all';
  elsif v_role='staff' and nullif(private.community_key(v_community),'') is not null then v_scope:='community';
  else raise exception 'ROLE_NOT_ALLOWED'; end if;

  with work as materialized (
    select w.source_pcucode,w.source_pid,w.volunteer_pid,w.task_type,w.status
    from public.field_work_items_v200 w
    where w.volunteer_pid is not null
      and (v_role='admin' or private.community_key(w.community)=private.community_key(v_community))
  ), items as (
    select w.volunteer_pid,w.task_type,w.status from work w where w.task_type in ('ncd','elderly9')
    union all
    select w.volunteer_pid,w.task_type,c.status
    from private.child_field_items_v241(v_scope,null,'','',null,0) c
    join work w using (source_pcucode,source_pid,task_type)
  ), counted as (
    select volunteer_pid,task_type,count(*) target,
      count(*) filter (where status in ('complete','complete_late')) complete,
      count(*) filter (where status='partial') partial
    from items group by volunteer_pid,task_type
  )
  select coalesce(jsonb_agg(jsonb_build_array(volunteer_pid,task_type,target,complete,partial)
    order by volunteer_pid,task_type),'[]'::jsonb) into v_rows from counted;
  return jsonb_build_object('counted_at',now(),'rows',v_rows);
end $$;

revoke all on function public.field_volunteer_tasks_v289() from public, anon;
grant execute on function public.field_volunteer_tasks_v289() to authenticated;
