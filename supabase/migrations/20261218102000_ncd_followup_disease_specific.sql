-- Preserve existing external-diagnosis records and scope each exclusion to its disease.
do $guard$
declare src text; original text; changed text;
begin
 select prosrc,pg_get_functiondef(oid) into src,original from pg_proc where oid='private.ncd_main_cases_v2201()'::regprocedure;
 if md5(src)<>'a6e3fe80a15b34710fbf47599373aee3' then raise exception 'Unexpected case function definition'; end if;
 changed:=replace(original,'d.source_pcucode=t.source_pcucode and d.source_pid=t.source_pid)', 'd.source_pcucode=t.source_pcucode and d.source_pid=t.source_pid and d.kind=t.kind)');
 if changed=original then raise exception 'Diagnosis predicate not found'; end if;
 alter table private.ncd_external_diagnoses drop constraint ncd_external_diagnoses_pkey;
 alter table private.ncd_external_diagnoses add primary key (source_pcucode,source_pid,kind);
 execute changed;
end $guard$;
notify pgrst,'reload schema';
