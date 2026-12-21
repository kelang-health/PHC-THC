CREATE FUNCTION public.field_work_list_v243(p_scope text DEFAULT 'self'::text, p_task_type text DEFAULT ''::text, p_status text DEFAULT ''::text, p_volunteer_pid bigint DEFAULT NULL::bigint, p_community text DEFAULT ''::text, p_assignment text DEFAULT 'all'::text, p_owner_pid bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(source_pcucode text, source_pid bigint, display_name text, age_years integer, hcode text, house_no text, moo text, community text, volunteer_pid bigint, task_type text, task_label text, status text, progress_percent integer, priority text, last_activity_at timestamp with time zone, completed_at timestamp with time zone, assignment_status text, assignment_reason text, assignment_label text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid:=auth.uid();v_role text;v_community text;v_pid bigint;v_owner bigint:=p_owner_pid;
  v_scope text:=lower(btrim(coalesce(p_scope,'self')));v_assignment text:=lower(btrim(coalesce(p_assignment,'all')));
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select role,profiles.community,profiles.volunteer_pid into v_role,v_community,v_pid from public.profiles where user_id=v_uid and active=true limit 1;
  if not found then raise exception 'PROFILE_NOT_ACTIVE'; end if;
  if v_role='admin' then v_scope:='all';v_owner:=null;
  elsif v_role='user' then v_scope:='self';v_owner:=v_pid;
  elsif v_role='staff' then
    if v_scope='volunteer' then
      if v_owner is null or not exists(select 1 from public.profiles p join public.volunteers v on v.source_pid=p.volunteer_pid and v.active=true
        where p.active=true and p.role='user' and p.volunteer_pid=v_owner and private.community_key(p.community)=private.community_key(v_community))
      then raise exception 'VOLUNTEER_SCOPE_NOT_ALLOWED'; end if;
    elsif v_scope not in ('self','community') then v_scope:='self';v_owner:=v_pid;
    else v_owner:=case when v_scope='self' then v_pid else null end; end if;
  else raise exception 'ROLE_NOT_ALLOWED'; end if;
  if v_assignment not in ('all','assigned','fallback','unresolved') then v_assignment:='all'; end if;
  if v_scope<>'community' and v_role<>'admin' then v_assignment:='all'; end if;

  if v_assignment='fallback' then v_assignment:='staff_fallback'; end if;
  return query
  with active_vhv as materialized(select distinct v.source_pid from public.volunteers v where v.active=true),
  active_ops as materialized(select distinct v.source_pid from public.volunteers v join public.profiles p on p.volunteer_pid=v.source_pid where v.active=true and p.active=true and p.role in ('user','staff')),
  children as materialized (
    select * from private.child_field_items_v241(v_scope,v_owner,coalesce(btrim(p_task_type),''),p_community,null,0)
  ), classified as(
    select w.*,coalesce(c.status,w.status) field_status,coalesce(c.task_label,w.task_label) field_label,case when nullif(private.community_key(w.community),'') is null then 'unresolved'
      when w.volunteer_pid is null or av.source_pid is null or ao.source_pid is null then 'staff_fallback' else 'assigned' end a_status,
      case when nullif(private.community_key(w.community),'') is null then 'missing_community' when w.volunteer_pid is null then 'no_volunteer'
      when av.source_pid is null then 'inactive_volunteer' when ao.source_pid is null then 'no_active_user' else 'assigned' end a_reason
    from public.field_work_items_v200 w left join children c using(source_pcucode,source_pid,task_type)
    left join active_vhv av on av.source_pid=w.volunteer_pid left join active_ops ao on ao.source_pid=w.volunteer_pid
    where (v_role='admin' or (v_scope in ('self','volunteer') and v_owner is not null and w.volunteer_pid=v_owner)
      or (v_role='staff' and v_scope='community' and private.community_key(w.community)=private.community_key(v_community)))
      and (coalesce(btrim(p_task_type),'')='' or w.task_type=p_task_type) and (w.task_type not in ('growth','child_development') or c.status is not null)
      and (p_volunteer_pid is null or w.volunteer_pid=p_volunteer_pid)
      and (coalesce(btrim(p_community),'')='' or private.community_key(w.community)=private.community_key(p_community))
  )
  select w.source_pcucode,w.source_pid,w.display_name,w.age_years,w.hcode,w.house_no,w.moo,w.community,w.volunteer_pid,
    w.task_type,w.field_label,w.field_status,
    case when w.field_status in ('complete','complete_late') and w.task_type in ('growth','child_development') then 100
         when w.field_status='due' and w.task_type in ('growth','child_development') then 0 else w.progress_percent end,w.priority,w.last_activity_at,w.completed_at,w.a_status::text,w.a_reason::text,
    case when w.a_reason='missing_community' then 'ไม่ระบุชุมชน · ส่งให้ Admin ตรวจสอบ'
      when w.a_reason='no_volunteer' then 'ยังไม่มี อสม.รับผิดชอบ · Staff ดูแลชั่วคราว'
      when w.a_reason='inactive_volunteer' then 'อสม.เดิมไม่ปฏิบัติงานแล้ว · Staff ดูแลชั่วคราว'
      when w.a_reason='no_active_user' then 'มี อสม.แต่ยังไม่มีบัญชีใช้งาน · Staff ดูแลชั่วคราว' else 'มีผู้รับผิดชอบ' end::text
  from classified w where (v_assignment='all' or w.a_status=v_assignment)
    and (coalesce(p_status,'')='' or w.field_status=p_status
      or (p_status='complete' and w.field_status='complete_late')
      or (p_status='pending' and w.field_status in ('partial','due')))
  order by case w.priority when 'red' then 0 when 'orange' then 1 when 'yellow' then 2 else 3 end,
    case w.field_status when 'due' then 0 when 'partial' then 1 else 2 end,w.community,w.house_no,w.display_name,w.task_type,w.source_pcucode,w.source_pid
  limit least(greatest(coalesce(p_limit,50),1),100) offset greatest(coalesce(p_offset,0),0);
end;
$function$;

create function public.child_report_summary_v243(p_scope text,p_owner_pid bigint)
returns jsonb language sql stable security definer set search_path='' as $$
  with totals as (
    select task_type,count(*) target,
      count(*) filter(where status in ('complete','complete_late')) complete,
      count(*) filter(where status='complete_late') late,
      count(*) filter(where status='partial') partial,
      count(*) filter(where status='due') due
    from private.child_field_items_v241(p_scope,p_owner_pid,'','',null,0)
    group by task_type
  )
  select coalesce(jsonb_agg(to_jsonb(totals)),'[]'::jsonb) from totals
$$;
revoke all on function public.field_work_list_v243(text,text,text,bigint,text,text,bigint,integer,integer), public.child_report_summary_v243(text,bigint) from public,anon;
grant execute on function public.field_work_list_v243(text,text,text,bigint,text,text,bigint,integer,integer), public.child_report_summary_v243(text,bigint) to authenticated;
