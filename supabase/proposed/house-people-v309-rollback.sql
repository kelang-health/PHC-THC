-- Puts the six functions back word for word and takes away what house-people-v309.sql added. First set people:false in prb-flags-v294.mjs.
-- The officers' list and its history (health_person_residence_status, _events) stay. Bookings and screenings already saved stay.
do $do$
declare x record; d text;
begin
  for x in select * from (values
    ('private.health_can_access_person(text,bigint)','p.active = true','(p.active = true or private.prb_resident_v309(p.source_pcucode,p.source_pid))'),
    ('public.screening_plan_for_person_v2023(text,bigint,date)','source_pid=p_source_pid and active=true;','source_pid=p_source_pid and (active=true or private.prb_resident_v309(source_pcucode,source_pid));'),
    ('public.screening_plan_for_person_v2023(text,bigint,date)','if p.jhcis_typelive not in (1,3) then','if p.jhcis_typelive not in (1,3) and not private.prb_resident_v309(p.source_pcucode,p.source_pid) then'),
    ('public.start_age_screening_v190(text,bigint,date)','source_pid=p_source_pid and active=true;','source_pid=p_source_pid and (active=true or private.prb_resident_v309(source_pcucode,source_pid));'),
    ('public.save_health_ncd_screening(text,bigint,date,numeric,numeric,numeric,integer,integer,integer,text,boolean,boolean,boolean,boolean,text,uuid)','source_pid=p_source_pid and active=true;','source_pid=p_source_pid and (active=true or private.prb_resident_v309(source_pcucode,source_pid));'),
    ('private.svc_people_v268(bigint)','hp.hcode=h.hcode and hp.active','hp.hcode=h.hcode and (hp.active or exists(select 1 from private.prb_residents_v309 c where c.source_pcucode=hp.source_pcucode and c.source_pid=hp.source_pid and c.house_pcucode=hp.house_pcucode and c.hcode=hp.hcode and hp.jhcis_typelive in (2,4)))'),
    ('public.svc_booking_book_v270(bigint,text,integer[],text)','if not found then raise exception ''ไม่พบบุคคลนี้ในกลุ่มที่ท่านจองให้ได้''','if not found and private.prb_resident_v309(v_pcu,p_pid) and private.prb_resident_round_v309(r.id,v_pcu,p_pid) then v_confirm:=true; elsif not found then raise exception ''ไม่พบบุคคลนี้ในกลุ่มที่ท่านจองให้ได้''')
  ) v(fn,was,now_is) loop
    d:=pg_get_functiondef(x.fn::regprocedure);
    if (length(d)-length(replace(d,x.now_is,'')))/length(x.now_is)<>1 then raise exception 'SOURCE_CHANGED %',x.fn; end if;
    execute replace(d,x.now_is,x.was);
  end loop;
end $do$;
drop function public.prb_away_people_v309(uuid,text),public.prb_resident_confirm_v309(text,bigint,boolean),public.prb_resident_undo_v309(text,bigint),public.svc_booking_away_v309(text);
drop function private.prb_resident_round_v309(integer,text,bigint),private.prb_resident_v309(text,bigint),private.prb_away_v309();
drop table private.prb_residents_v309;
-- private.prb_backup_v309 keeps the earlier texts; drop it once the md5 of each function has been compared with it.
