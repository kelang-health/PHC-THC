-- Aggregate-only reader. Existing report generation/clinical definitions remain authoritative.
create or replace function public.admin_community_summary_v2228()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 v_generation uuid; v_generated timestamptz; v_result jsonb; v_period text;
begin
 if auth.uid() is null or not exists (
   select 1 from public.profiles where user_id=auth.uid() and active and role='admin'
 ) then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 select current_generation,generated_at into v_generation,v_generated
 from public.report_snapshot_state_v2031 where singleton;
 if v_generation is null then raise exception 'REPORT_SNAPSHOT_NOT_READY'; end if;
 select payload->>'period_start' into v_period from public.report_snapshot_cache_v2031
 where generation=v_generation and report_key='field' and scope_type='all' and scope_key='*';
 with snapshots as materialized (
  select report_key,scope_key,payload from public.report_snapshot_cache_v2031
  where generation=v_generation and scope_type='community' and report_key in ('care','field')
 ), houses as (
  select private.community_key(coalesce(nullif(btrim(h.community),''),'ยังไม่ระบุชุมชน')) community_key,
   max(coalesce(nullif(btrim(h.community),''),'ยังไม่ระบุชุมชน')) community,
   count(*) total_houses,
   count(*) filter(where private.house_is_school_only_v2225(h)) special_houses,
   count(*) filter(where not private.house_is_school_only_v2225(h)) normal_houses,
   count(*) filter(where h.latitude is not null and h.longitude is not null) mapped_houses
  from public.houses h where h.superseded_by is null and h.verification_status='verified_jhcis'
  group by 1
 ), names as (
  select community_key,community from houses
  union select private.community_key(name),name from public.communities where active
 ), keys as (
  select scope_key community_key from snapshots union select community_key from names
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'key',k.community_key,'community',coalesce(n.community,'ยังไม่ระบุชุมชน'),
  'care_available',c.payload is not null,'field_available',f.payload is not null,
  'people',c.payload->'service_people','household_people',c.payload->'household_people',
  'early_child',c.payload->'early_child','school_age',c.payload->'school_age',
  'youth',c.payload->'youth','working_age',c.payload->'working_age','older_people',c.payload->'older_people',
  'houses',coalesce(h.total_houses,0),'normal_houses',coalesce(h.normal_houses,0),
  'special_houses',coalesce(h.special_houses,0),'mapped_houses',coalesce(h.mapped_houses,0),
  'tasks',coalesce(f.payload->'tasks','[]'::jsonb)
 ) order by coalesce(n.community,k.community_key)),'[]'::jsonb) into v_result
 from keys k
 left join (select community_key,max(community) community from names group by 1) n using(community_key)
 left join houses h using(community_key)
 left join snapshots c on c.scope_key=k.community_key and c.report_key='care'
 left join snapshots f on f.scope_key=k.community_key and f.report_key='field';
 return jsonb_build_object('generation',v_generation,'snapshot_generated_at',v_generated,
  'houses_counted_at',statement_timestamp(),'period_start',v_period,'communities',v_result,
  'community_source','JHCIS house community (villagecommunity.communityname)',
  'metric_note','ยอดคัดกรองตามรอบรายงานเดิม หน่วยเป็นงาน ไม่ใช่ KPI HDC ทางการ; ประชากรฐานบริการตามเกณฑ์ระบบ; บ้านพิเศษโรงเรียนเก็บเฉพาะทะเบียนบ้าน');
end $$;
revoke all on function public.admin_community_summary_v2228() from public,anon;
grant execute on function public.admin_community_summary_v2228() to authenticated;
