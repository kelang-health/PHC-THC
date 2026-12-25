-- A positive 2Q answered in the diabetes and blood pressure form now opens a follow-up for staff,
-- the same kind the 15-34 years 2Q form already opens. Before this it was only stored with the screening.
-- Applies from now on; earlier screenings are not touched. No clinical threshold changes.
create or replace function private.open_ncd_2q_followup_v284()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare
  v_months integer;
  v_route text;
  v_fy_start date;
  v_session uuid;
  v_birth date;
begin
  select birth_date into v_birth from public.health_persons
  where source_pcucode=new.source_pcucode and source_pid=new.source_pid;
  v_months:=(extract(year from age(new.screened_on,v_birth))*12+extract(month from age(new.screened_on,v_birth)))::integer;
  v_route:=private.screening_route_v190(v_months);
  v_fy_start:=make_date(extract(year from new.screened_on)::integer-case when extract(month from new.screened_on)>=10 then 0 else 1 end,10,1);

  -- An older person keeps one 9-domain round a year: never open a second, empty one beside it.
  if v_route='elderly_60_plus' then
    select s.id into v_session from public.screening_sessions s
    where s.source_pcucode=new.source_pcucode and s.source_pid=new.source_pid and s.route='elderly_60_plus'
      and s.screening_date between v_fy_start and new.screened_on and s.elderly9_status in ('complete','in_progress')
    order by (s.elderly9_status='complete') desc,s.screening_date desc,s.updated_at desc limit 1;
  end if;
  if v_session is null then
    insert into public.screening_sessions(source_pcucode,source_pid,house_pcucode,hcode,screening_date,age_years,age_months,route,
      ncd_screening_id,ncd_status,elderly9_status,started_by)
    values(new.source_pcucode,new.source_pid,new.house_pcucode,new.hcode,new.screened_on,v_months/12,v_months,v_route,
      new.id,case when v_route in ('ncd_35_59','elderly_60_plus') then 'complete' else 'not_required' end,
      case when v_route='elderly_60_plus' then 'in_progress' else 'not_required' end,new.recorded_by)
    on conflict(source_pcucode,source_pid,screening_date,started_by) do update set updated_at=now()
    returning id into v_session;
  end if;

  insert into public.screening_followups(session_id,source_pcucode,source_pid,followup_type,domain_code,priority,summary,created_by)
  values(v_session,new.source_pcucode,new.source_pid,'mental_health','2q','orange','ผล 2Q จากการคัดกรองเบาหวาน ความดัน ควรให้เจ้าหน้าที่ประเมินต่อ',new.recorded_by)
  on conflict(session_id,followup_type,domain_code) do update
    set status='open',summary=excluded.summary,completed_at=null,updated_at=now();
  return new;
end;
$function$;
revoke all on function private.open_ncd_2q_followup_v284() from public,anon,authenticated;

drop trigger if exists trg_open_ncd_2q_followup_v284 on public.health_ncd_screenings;
create trigger trg_open_ncd_2q_followup_v284
after update of mental_2q_result on public.health_ncd_screenings
for each row when (new.mental_2q_result is true and old.mental_2q_result is distinct from true)
execute function private.open_ncd_2q_followup_v284();
