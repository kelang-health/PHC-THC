-- Read-only drill-down from the same operational work items used by the dashboard.
begin;
create function public.admin_pending_field_report_v230(
 p_filter text default '', p_task text default '', p_community text default '',
 p_search text default '', p_page integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; read_at timestamptz:=statement_timestamp();
begin
 if auth.uid() is null or not exists (
  select 1 from public.profiles p where p.user_id=auth.uid() and p.active and p.role='admin'
 ) then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_filter is null or p_filter not in ('','due','partial') or p_task is null
  or p_task not in ('','ncd','elderly9','growth','child_development')
  or p_community is null or p_search is null or length(p_search)>100
  or p_page is null or p_page<0 then
  raise exception 'INVALID_FILTER' using errcode='22023';
 end if;

 with pending as materialized (
  select w.source_pcucode,w.source_pid,w.display_name,w.house_no,w.moo,w.volunteer_pid,
   'c:'||coalesce(private.community_key(w.community),'') community_key,
   coalesce(nullif(btrim(w.community),''),'ยังไม่ระบุชุมชน') community,
   w.task_type,w.task_label,w.status,w.progress_percent
  from public.field_work_items_v200 w
  where w.status in ('due','partial') and (p_filter='' or w.status=p_filter)
   and (p_task='' or w.task_type=p_task)
 ), community_names as (
  select community_key,min(community) community from pending group by community_key
 ), people as materialized (
  select p.source_pcucode,p.source_pid,p.community_key,min(p.display_name) name,
   min(p.house_no) house,min(p.moo) moo,min(p.volunteer_pid) volunteer_pid,
   jsonb_agg(jsonb_build_object('type',p.task_type,'label',p.task_label,'status',p.status,
     'progress',p.progress_percent) order by p.task_type) tasks,
   count(*) task_count
  from pending p
  where (p_community='' or p.community_key=p_community)
   and (p_search='' or strpos(lower(concat_ws(' ',p.display_name,p.house_no)),lower(btrim(p_search)))>0)
  group by p.source_pcucode,p.source_pid,p.community_key
 ), page as (
  select n.community,p.* from people p join community_names n using (community_key)
  order by n.community,p.moo,p.house,p.name,p.source_pcucode,p.source_pid
  limit 30 offset p_page::bigint*30
 )
 select jsonb_build_object(
  'period_start',private.field_period_start_v200(),'read_at',read_at,
  'total',(select count(*) from people),'task_total',(select coalesce(sum(task_count),0) from people),
  'communities',case when p_page=0 then (select coalesce(jsonb_agg(
   jsonb_build_object('key',community_key,'label',community) order by community),'[]'::jsonb)
   from community_names) end,
  'rows',(select coalesce(jsonb_agg(jsonb_build_object(
   'name',p.name,'house',p.house,'moo',p.moo,'community',p.community,'community_key',p.community_key,
   'volunteer',case when vhv.matches=1 and vhv.is_active then nullif(btrim(vhv.name),'') end,
   'assignment',case when p.volunteer_pid is null then 'unassigned'
    when vhv.matches<>1 or not vhv.is_active or nullif(btrim(vhv.name),'') is null then 'check_registry' else 'assigned' end,
   'tasks',p.tasks)
   order by p.community,p.moo,p.house,p.name,p.source_pcucode,p.source_pid),'[]'::jsonb)
   from page p left join lateral (
    select count(*) matches,min(v.display_name) name,bool_and(v.active) is_active
    from public.volunteers v where v.source_pid=p.volunteer_pid
   ) vhv on true)
 ) into result;
 return result;
end; $$;
revoke all on function public.admin_pending_field_report_v230(text,text,text,text,integer) from public,anon;
grant execute on function public.admin_pending_field_report_v230(text,text,text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
