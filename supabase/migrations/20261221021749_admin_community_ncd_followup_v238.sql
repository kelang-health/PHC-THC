-- Read-only summary of the existing open NCD worklist (one person per disease).
create function public.admin_community_ncd_followup_v238(p_start date,p_end date,p_kind text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_snapshot timestamptz; v_communities jsonb;
begin
 if auth.uid() is null or not exists (
   select 1 from public.profiles where user_id=auth.uid() and active and role='admin'
 ) then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('bp','dtx') or p_start is null or p_end is null
    or p_start > p_end or p_end > (now() at time zone 'Asia/Bangkok')::date
    or p_end-p_start > 365 then raise exception 'INVALID_RANGE'; end if;

 select s.snapshot_at into v_snapshot from private.ncd_main_sync_state_v2201 s
 where s.source_pcucode='06116';
 if v_snapshot is null then return jsonb_build_object('available',false); end if;

 with cases as materialized (
   select distinct on (c.source_pcucode,c.source_pid)
     c.source_screen_id,c.screened_on,
     coalesce(nullif(btrim(c.community),''),'ยังไม่ระบุชุมชน') community
   from private.ncd_main_cases_v2201() c
   where c.kind=p_kind and c.source_pcucode='06116' and c.screened_on between p_start and p_end
   order by c.source_pcucode,c.source_pid,c.screened_on desc,c.source_screen_id
 ), measures as materialized (
   select m.main_target_id,m.measured_on,m.period,m.sequence,m.fasting
   from cases c join private.ncd_field_results_v2203 m on m.main_target_id=c.source_screen_id
   where m.kind=p_kind and m.measured_on between c.screened_on and p_end
 ), measured as (
   select main_target_id,bool_or(fasting is true) fasted from measures group by 1
 ), bp_days as (
   select main_target_id,measured_on,
     measured_on-row_number() over(partition by main_target_id order by measured_on)::int streak
   from measures where p_kind='bp' group by main_target_id,measured_on
   having count(distinct (period,sequence)) filter(where period is not null and sequence is not null)=4
 ), bp_complete as (
   select distinct main_target_id from (
     select main_target_id from bp_days group by main_target_id,streak having count(*)>=7
   ) streaks
 ), status as (
   select private.community_key(c.community) key,c.community,
     case when (p_kind='dtx' and m.fasted) or b.main_target_id is not null then 'complete'
          when m.main_target_id is not null then 'partial' else 'due' end state
   from cases c left join measured m on m.main_target_id=c.source_screen_id
   left join bp_complete b on b.main_target_id=c.source_screen_id
 ), totals as (
   select key,min(community) community,count(*) target,
     count(*) filter(where state='complete') complete,
     count(*) filter(where state='partial') partial,
     count(*) filter(where state='due') due
   from status group by key
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'key',key,'community',community,'field_available',true,
   'tasks',jsonb_build_array(jsonb_build_object(
     'task_type','followup_'||p_kind,'target',target,'complete',complete,'partial',partial,'due',due))
 ) order by community,key),'[]'::jsonb) into v_communities from totals;

 return jsonb_build_object(
   'available',true,'communities',v_communities,'period_start',p_start,'period_end',p_end,
   'snapshot_generated_at',v_snapshot,'targets_counted_at',statement_timestamp(),
   'metric_note',case p_kind
     when 'dtx' then 'บันทึกครบ = มี DTX ที่ระบุว่าอดอาหาร ตามข้อมูลที่บันทึกในระบบ'
     else 'บันทึกครบ = มี Home BP ครบ 4 ช่องต่อวัน 7 วันต่อเนื่อง ตามข้อมูลที่บันทึกในระบบ'
   end);
end $$;
revoke all on function public.admin_community_ncd_followup_v238(date,date,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_community_ncd_followup_v238(date,date,text) to authenticated;
