-- Made-up people only. Birth dates are around 1 January 2027, the age date of fiscal year 2570.
insert into auth.users(id,email) values ('00000000-0000-4000-8000-000000000001','a@example.test'),('00000000-0000-4000-8000-000000000002','c@example.test'),('00000000-0000-4000-8000-000000000003','v@example.test') on conflict do nothing;
insert into public.communities(moo,name) values ('1','ชุมชนทดสอบ') on conflict do nothing;
insert into public.volunteers(source_pcucode,source_pid,display_name,community,moo,anchor_status) values ('09999',101,'อสม. ทดสอบ หนึ่ง','ชุมชนทดสอบ','1','confirmed'),('09999',102,'ประธาน ทดสอบ','ชุมชนทดสอบ','1','confirmed') on conflict do nothing;
insert into public.profiles(user_id,display_name,role,community,active,volunteer_pid) values
 ('00000000-0000-4000-8000-000000000001','แอดมิน ทดสอบ','admin','',true,null),('00000000-0000-4000-8000-000000000002','ประธาน ทดสอบ','staff','ชุมชนทดสอบ',true,102),('00000000-0000-4000-8000-000000000003','อสม. ทดสอบ หนึ่ง','user','ชุมชนทดสอบ',true,101)
 on conflict(user_id) do update set role=excluded.role,community=excluded.community,active=true,volunteer_pid=excluded.volunteer_pid;
insert into public.houses(source_pcucode,hcode,house_no,moo,community,volunteer_pid,verification_status) values ('09999','1','1/1','1','ชุมชนทดสอบ',101,'verified_jhcis'),('09999','2','2/2','1','ชุมชนทดสอบ',102,'verified_jhcis');
insert into public.health_persons(source_pcucode,source_pid,house_pcucode,hcode,display_name,birth_date,has_dm,has_ht,active,service_population_eligible,ncd_base_eligible,jhcis_typelive)
select '09999',n,'09999',case when n%2=0 then '2' else '1' end,'คนสมมติ '||lpad(n::text,2,'0'),b::date,dm,ht,active,service,true,1 from (values
 (1,'1992-01-01',false,false,true,true),(2,'1992-01-02',false,false,true,true),(3,'1980-05-05',true,false,true,true),(4,'1980-05-05',true,true,true,true),
 (5,'1980-05-05',true,false,true,true),(6,'1980-05-05',true,false,true,true),(7,'1980-05-05',true,true,true,true),(8,'1967-01-01',false,false,true,true),
 (9,'1967-01-02',true,true,true,true),(10,'1960-05-05',true,true,true,true),(11,'1970-05-05',false,true,true,true),(12,'1950-05-05',false,false,true,true),
 (13,'1967-02-10',false,false,true,true),(14,null,false,false,true,true),(15,'1970-05-05',false,false,false,true),(16,'1970-05-05',false,false,true,false),
 (17,'1992-02-10',false,false,true,true)) x(n,b,dm,ht,active,service);
-- Work already done this year: 3 (diabetes known, high pressure), 5, 8, 12 and, once 35, number 17 who counts next year.
insert into public.health_ncd_screenings(source_pcucode,source_pid,house_pcucode,hcode,screened_on,weight_kg,height_cm,waist_cm,sbp,dbp,glucose_mg_dl,glucose_type,bp_status,glucose_status,ncd_status,severity,request_id,recorded_by,record_mode,recorded_at)
select '09999',n,'09999',case when n%2=0 then '2' else '1' end,current_date-1,60,160,80,sbp,80,glu,case when glu is null then 'unknown' else 'fasting' end,bp,g,'ทดสอบ',sev,gen_random_uuid(),'00000000-0000-4000-8000-000000000001','production',now()-interval '1 day' from (values
 (3,165,null::int,'ความดันสูงระดับ 2','ไม่ได้ตรวจ','alert'),(5,118,95,'Normal','อยู่ในช่วงคัดกรองปกติ','normal'),(8,118,95,'Normal','อยู่ในช่วงคัดกรองปกติ','normal'),
 (12,165,130,'ความดันสูงระดับ 2','น้ำตาลอดอาหารสูง','alert'),(17,118,95,'Normal','อยู่ในช่วงคัดกรองปกติ','normal')) x(n,sbp,glu,bp,g,sev)
where n<>17 or current_date>'2027-02-12';
insert into public.screening_sessions(source_pcucode,source_pid,house_pcucode,hcode,screening_date,age_years,age_months,route,ncd_status,elderly9_status,completed_domains,started_by)
select '09999',n,'09999','1',current_date-1,60,725,'elderly_60_plus','complete','complete','{}','00000000-0000-4000-8000-000000000001' from (values (12),(13)) x(n) where n=12 or current_date>'2027-02-12';
