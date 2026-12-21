
begin;

do $patch$
declare
  ddl text;
  old_text text := 'set ncd_target=(coalesce(age_years,0)>=35 and not coalesce(has_dm,false) and not coalesce(has_ht,false)) where source_pcucode is not null and source_pid is not null;';
  new_text text := 'set ncd_target=(birth_date is not null and extract(year from age(v_fy_start,birth_date))::int>=35 and not coalesce(has_dm,false) and not coalesce(has_ht,false)) where source_pcucode is not null and source_pid is not null;';
begin
  select pg_get_functiondef(p.oid) into ddl
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='refresh_screening_target_cache_v2030'
  order by p.oid desc limit 1;

  if ddl is null then raise exception 'REFRESH_SCREENING_TARGET_CACHE_FUNCTION_NOT_FOUND'; end if;
  if position(old_text in ddl)=0 then raise exception 'NCD_TARGET_REFERENCE_PATTERN_NOT_FOUND'; end if;

  ddl:=replace(ddl,old_text,new_text);
  execute ddl;
end
$patch$;

do $patch$
declare
  ddl text;
  old_text text := 'WHERE b.age_years >= 35 AND NOT COALESCE(b.has_ht, false) AND NOT COALESCE(b.has_dm, false)';
  new_text text := 'WHERE b.birth_date IS NOT NULL AND EXTRACT(year FROM age(cfg.period_start::timestamp with time zone, b.birth_date::timestamp with time zone))::integer >= 35 AND NOT COALESCE(b.has_ht, false) AND NOT COALESCE(b.has_dm, false)';
begin
  select pg_get_viewdef('public.field_work_items_v200'::regclass,true) into ddl;
  if ddl is null then raise exception 'FIELD_WORK_ITEMS_VIEW_NOT_FOUND'; end if;
  if position(old_text in ddl)=0 then raise exception 'FIELD_WORK_NCD_REFERENCE_PATTERN_NOT_FOUND'; end if;

  ddl:=replace(ddl,old_text,new_text);
  execute 'create or replace view public.field_work_items_v200 as '||ddl;
  execute 'alter view public.field_work_items_v200 set (security_invoker=true)';
end
$patch$;

with fy as (
  select greatest(
    date '2026-10-01',
    case when extract(month from current_date)>=10
      then make_date(extract(year from current_date)::int,10,1)
      else make_date(extract(year from current_date)::int-1,10,1)
    end
  ) as fy_start
)
update public.health_screening_target_cache_v2030 c
set ncd_target=(
  c.birth_date is not null
  and extract(year from age(fy.fy_start,c.birth_date))::int>=35
  and not coalesce(c.has_dm,false)
  and not coalesce(c.has_ht,false)
)
from fy
where c.source_pcucode is not null and c.source_pid is not null;

insert into public.app_settings(key,value)
values(
  'canonical_ncd_reference_date_v2192',
  jsonb_build_object(
    'version','2.1.92',
    'active',true,
    'definition','age_35_plus_at_fiscal_year_start_and_no_dm_and_no_ht',
    'reference_rule','fiscal_year_start_not_current_date',
    'fy2570_start','2026-10-01'
  )
)
on conflict(key) do update set value=excluded.value,updated_at=now();

notify pgrst,'reload schema';

commit;
