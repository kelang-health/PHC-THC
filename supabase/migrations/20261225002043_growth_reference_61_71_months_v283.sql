-- Growth reference for children aged 61-71 months (5 years 1 month to 5 years 11 months).
-- The Department of Health extended its 0-5 year criteria to this age, but the imported table stops at 60 months
-- and starts again at 72, so height and weight for age could not be read for any child in between.
-- Source: Bureau of Nutrition charts for ages 0-5, B.E. 2564, boys and girls, which run to 72 months
--   https://nutrition2.anamai.moph.go.th/th/kidgraph
-- No official number table was found for these months: the cut-offs are read from the vector lines of those charts.
-- The same reading of the months already in the table differs from it by at most 0.2 cm or 0.2 kg.
-- Bands follow the table's own convention: level1/level2 end 0.1 below the -2 SD and -1.5 SD lines.
-- min_value/max_value only screen out impossible entries; they continue the 48-60 month trend and are not on the charts.
insert into private.growth_age_reference_v204
(reference_version,age_months,sex,metric,min_value,level1_high,level2_high,level3_high,level4_high,max_value)
select 'DOH-JHCIS-GROWTH-2026.09.12',v.* from (values
(61,1,'weight_for_age',7.3,14.1,15.0,22.7,24.4,35.6),
(61,1,'height_for_age',82.5,101.0,103.3,117.3,119.6,138.6),
(61,2,'weight_for_age',7.0,13.8,14.7,23.2,25.2,39.3),
(61,2,'height_for_age',81.2,100.2,102.6,117.0,119.4,138.8),
(62,1,'weight_for_age',7.4,14.2,15.2,22.9,24.6,36.0),
(62,1,'height_for_age',82.9,101.5,103.7,117.7,120.1,139.4),
(62,2,'weight_for_age',7.1,13.9,14.8,23.4,25.4,39.8),
(62,2,'height_for_age',81.6,100.7,103.1,117.5,119.9,139.6),
(63,1,'weight_for_age',7.4,14.3,15.3,23.1,24.9,36.5),
(63,1,'height_for_age',83.2,101.9,104.2,118.2,120.5,140.1),
(63,2,'weight_for_age',7.1,14.0,14.9,23.6,25.7,40.4),
(63,2,'height_for_age',81.9,101.1,103.5,117.9,120.3,140.4),
(64,1,'weight_for_age',7.5,14.4,15.4,23.3,25.1,36.9),
(64,1,'height_for_age',83.5,102.3,104.6,118.6,120.9,140.9),
(64,2,'weight_for_age',7.1,14.1,15.0,23.8,25.9,40.9),
(64,2,'height_for_age',82.2,101.5,104.0,118.4,120.8,141.2),
(65,1,'weight_for_age',7.5,14.6,15.5,23.5,25.3,37.3),
(65,1,'height_for_age',83.9,102.8,105.0,119.0,121.4,141.7),
(65,2,'weight_for_age',7.2,14.2,15.1,24.0,26.2,41.4),
(65,2,'height_for_age',82.6,102.0,104.4,118.8,121.2,142.0),
(66,1,'weight_for_age',7.5,14.7,15.6,23.7,25.6,37.7),
(66,1,'height_for_age',84.2,103.2,105.4,119.4,121.8,142.5),
(66,2,'weight_for_age',7.2,14.3,15.2,24.2,26.4,41.9),
(66,2,'height_for_age',82.9,102.4,104.8,119.3,121.7,142.8),
(67,1,'weight_for_age',7.6,14.8,15.7,23.9,25.8,38.1),
(67,1,'height_for_age',84.5,103.6,105.8,119.8,122.3,143.2),
(67,2,'weight_for_age',7.2,14.4,15.4,24.4,26.7,42.5),
(67,2,'height_for_age',83.2,102.8,105.3,119.7,122.2,143.5),
(68,1,'weight_for_age',7.6,14.9,15.9,24.1,26.0,38.5),
(68,1,'height_for_age',84.9,104.0,106.3,120.3,122.7,144.0),
(68,2,'weight_for_age',7.3,14.5,15.5,24.6,26.9,43.0),
(68,2,'height_for_age',83.6,103.2,105.7,120.2,122.7,144.3),
(69,1,'weight_for_age',7.7,15.0,16.0,24.3,26.3,39.0),
(69,1,'height_for_age',85.2,104.5,106.7,120.7,123.1,144.8),
(69,2,'weight_for_age',7.3,14.6,15.6,24.8,27.2,43.5),
(69,2,'height_for_age',83.9,103.7,106.2,120.6,123.1,145.1),
(70,1,'weight_for_age',7.7,15.2,16.1,24.5,26.5,39.4),
(70,1,'height_for_age',85.5,104.9,107.1,121.1,123.6,145.6),
(70,2,'weight_for_age',7.3,14.8,15.7,25.0,27.4,44.0),
(70,2,'height_for_age',84.2,104.1,106.6,121.0,123.6,145.9),
(71,1,'weight_for_age',7.8,15.3,16.2,24.7,26.7,39.8),
(71,1,'height_for_age',85.9,105.4,107.6,121.5,124.0,146.3),
(71,2,'weight_for_age',7.4,14.9,15.8,25.2,27.7,44.6),
(71,2,'height_for_age',84.6,104.5,107.1,121.5,124.0,146.7)
) v(age_months,sex,metric,min_value,level1_high,level2_high,level3_high,level4_high,max_value);

update public.growth_reference_versions_v204
set age_reference_rows=912,
    age_0_5_basis=age_0_5_basis||' · อายุ 61-71 เดือน อ่านค่าจากกราฟ 0-5 ปี สำนักโภชนาการ กรมอนามัย พ.ศ. 2564 (เพิ่ม 25 ธ.ค. 2569 ไม่รวมใน snapshot_sha256)'
where reference_version='DOH-JHCIS-GROWTH-2026.09.12';

-- Results saved before this change, kept so it can be undone. Removed together with the screening.
create table private.growth_results_before_61_71m_v283 (
  id uuid primary key references public.health_growth_screenings(id) on delete cascade,
  interpretation_code text,
  interpretation_label text,
  nutrition_result jsonb,
  replaced_at timestamptz not null default now()
);
alter table private.growth_results_before_61_71m_v283 enable row level security;
revoke all on private.growth_results_before_61_71m_v283 from public,anon,authenticated,service_role;

insert into private.growth_results_before_61_71m_v283(id,interpretation_code,interpretation_label,nutrition_result)
select id,interpretation_code,interpretation_label,nutrition_result from public.health_growth_screenings
where age_months between 61 and 71 and nutrition_result->>'overall_code'='reference_unavailable';

-- Only the reading of the result changes. Weight, height, age, date and recorder stay as saved.
update public.health_growth_screenings g
set nutrition_result=n.r,interpretation_code=n.r->>'overall_code',interpretation_label=n.r->>'overall_label'
from (
  select b.id,private.growth_interpret_v204(x.age_months,p.gender,x.weight_kg,x.height_cm) r
  from private.growth_results_before_61_71m_v283 b
  join public.health_growth_screenings x on x.id=b.id
  join public.health_persons p on p.source_pcucode=x.source_pcucode and p.source_pid=x.source_pid
) n
where g.id=n.id;

do $$
begin
  if (select count(*) from private.growth_age_reference_v204 where reference_version='DOH-JHCIS-GROWTH-2026.09.12')<>912
     or exists(select 1 from generate_series(0,227) m cross join (values(1),(2)) s(sex) cross join (values('weight_for_age'),('height_for_age')) t(metric)
       where not exists(select 1 from private.growth_age_reference_v204 r where r.reference_version='DOH-JHCIS-GROWTH-2026.09.12' and r.age_months=m and r.sex=s.sex and r.metric=t.metric)) then
    raise exception 'GROWTH_REFERENCE_GAP';
  end if;
  if private.growth_interpret_v204(66,'male',19.5,112.0)->>'overall_code'<>'good_growth'
     or private.growth_interpret_v204(66,'female',19.0,102.0)#>>'{height_for_age,level}'<>'1' then
    raise exception 'GROWTH_SELFCHECK_66M_FAILED';
  end if;
end $$;
