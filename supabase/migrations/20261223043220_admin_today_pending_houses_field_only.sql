do $m$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admin_today_v227()'::regprocedure);
  n := replace(d, 'FROM public.houses h WHERE h.superseded_by IS NULL', 'FROM public.houses h WHERE h.entry_source=''field'' AND h.superseded_by IS NULL');
  if n = d then raise exception 'PATTERN_NOT_FOUND'; end if;
  execute n;
end
$m$;