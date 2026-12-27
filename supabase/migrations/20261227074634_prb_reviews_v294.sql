-- Second part of v294: items to check, and the status history of a follow-up. Additive only.
set local lock_timeout='5s';
------------------------------------------------------------ B2/B6: things a person must check. Never merges or deletes.
create table private.prb_reviews_v294(
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('duplicate_person','person_without_house','volunteer_mismatch','duplicate_house','missing_birth','stale','moved','not_found','deceased')),
  ref text not null check(length(ref)<=120),
  house_id uuid references public.houses(id),source_pcucode text,source_pid bigint,
  community text not null default '',community_key text not null default '',note text not null default '' check(length(note)<=300),
  status text not null default 'waiting' check(status in ('waiting','checking','returned','resolved')),
  requested_by uuid not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create unique index prb_reviews_open_v294 on private.prb_reviews_v294(kind,ref) where status<>'resolved';
create index prb_reviews_scope_v294 on private.prb_reviews_v294(community_key,status,created_at);
create index prb_reviews_requester_v294 on private.prb_reviews_v294(requested_by,created_at);
create index prb_reviews_house_v294 on private.prb_reviews_v294(house_id);
create table private.prb_review_log_v294(
  id bigint generated always as identity primary key,review_id uuid not null references private.prb_reviews_v294(id) on delete cascade,
  status text not null,note text not null default '',actor uuid not null,at timestamptz not null default now());
create index prb_review_log_review_v294 on private.prb_review_log_v294(review_id,at);

create function private.prb_quality_v294(p_all boolean,p_key text) returns table(kind text,ref text,house_id uuid,house_no text,community text,source_pcucode text,source_pid bigint,display_name text,reason text)
language sql stable security definer set search_path='' as $$
  with h as materialized (select * from public.houses h where h.superseded_by is null and h.verification_status='verified_jhcis' and (p_all or private.community_key(h.community)=p_key)),
  p as materialized (select p.*,h.id hid,h.house_no hno,h.community hcom from public.health_persons p join h on h.source_pcucode=p.house_pcucode and h.hcode=p.hcode where p.active),
  sync as (select max(synced_at) at from public.health_persons where active)
  select 'duplicate_person','person:'||p.source_pcucode||':'||p.source_pid,p.hid,p.hno,p.hcom,p.source_pcucode,p.source_pid,p.display_name,
    'ชื่อและวันเกิดตรงกับอีก '||(d.n-1)||' รายการ ต้องตรวจว่าเป็นคนเดียวกันหรือไม่'
  from p join (select regexp_replace(lower(display_name),'\s+',' ','g') k,birth_date,count(*) n from p where birth_date is not null group by 1,2 having count(*)>1) d
    on d.k=regexp_replace(lower(p.display_name),'\s+',' ','g') and d.birth_date=p.birth_date
  union all
  -- The registry always needs a house code, so "no house" means a person tied to a replaced or unverified house.
  select 'person_without_house','person:'||q.source_pcucode||':'||q.source_pid,x.id,x.house_no,x.community,q.source_pcucode,q.source_pid,q.display_name,'ผูกกับบ้านที่ถูกแทนที่หรือยังไม่ยืนยันกับ JHCIS'
  from public.health_persons q join public.houses x on x.source_pcucode=q.house_pcucode and x.hcode=q.hcode
  where q.active and (x.superseded_by is not null or x.verification_status<>'verified_jhcis') and (p_all or private.community_key(x.community)=p_key)
  union all
  select 'volunteer_mismatch','house:'||h.id,h.id,h.house_no,h.community,null,null,null,
    case when h.volunteer_pid is null then 'บ้านยังไม่มี อสม. รับผิดชอบ' when v.source_pid is null then 'อสม. ที่ผูกไว้ไม่อยู่ในทะเบียนที่ใช้งาน' else 'ชุมชนของ อสม. ไม่ตรงกับชุมชนของบ้าน' end
  from h left join public.volunteers v on v.source_pid=h.volunteer_pid and v.active
  where exists(select 1 from p where p.hid=h.id) and (h.volunteer_pid is null or v.source_pid is null or private.community_key(v.community)<>private.community_key(h.community))
  union all
  select 'duplicate_house','house:'||h.id,h.id,h.house_no,h.community,null,null,null,'บ้านเลขที่ หมู่ และชุมชนตรงกับอีก '||(d.n-1)||' หลัง'
  from h join (select btrim(house_no) no,btrim(moo) moo,private.community_key(community) k,count(*) n from h where btrim(house_no) not in ('','0','-') group by 1,2,3 having count(*)>1) d
    on d.no=btrim(h.house_no) and d.moo=btrim(h.moo) and d.k=private.community_key(h.community)
  union all
  select 'missing_birth','person:'||p.source_pcucode||':'||p.source_pid,p.hid,p.hno,p.hcom,p.source_pcucode,p.source_pid,p.display_name,'ไม่มีวันเกิด ระบบจึงจัดกลุ่มอายุไม่ได้' from p where p.birth_date is null
  union all
  select 'stale','person:'||p.source_pcucode||':'||p.source_pid,p.hid,p.hno,p.hcom,p.source_pcucode,p.source_pid,p.display_name,
    'ไม่ได้ปรับปรุงพร้อมรอบล่าสุด (ครั้งล่าสุด '||to_char(p.synced_at at time zone 'Asia/Bangkok','DD/MM/YYYY')||')'
  from p cross join sync where p.synced_at<sync.at-interval '1 day'
$$;

create function private.prb_manager_v294(out r_all boolean,out r_key text) language plpgsql stable security definer set search_path='' as $$
declare v_role text;
begin
  v_role:=private.current_role();r_key:=private.community_key(private.current_community());r_all:=v_role='admin';
  if v_role is null or v_role not in ('admin','staff') or (v_role='staff' and coalesce(r_key,'')='') then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
end $$;

create function public.prb_quality_v294(p_kind text default '',p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s record; v jsonb;
begin
  select * into s from private.prb_manager_v294();
  with q as materialized (select * from private.prb_quality_v294(s.r_all,s.r_key)),
  page as (select q.*,exists(select 1 from private.prb_reviews_v294 r where r.kind=q.kind and r.ref=q.ref and r.status<>'resolved') queued
    from q where q.kind=p_kind order by community,house_no,ref limit least(greatest(coalesce(p_limit,30),1),100) offset greatest(coalesce(p_offset,0),0))
  select jsonb_build_object('as_of',now(),
    'counts',(select jsonb_object_agg(k,(select count(*) from q where q.kind=k)) from unnest(array['duplicate_person','person_without_house','volunteer_mismatch','duplicate_house','missing_birth','stale']) k),
    'total',(select count(*) from q where q.kind=p_kind),'rows',coalesce((select jsonb_agg(to_jsonb(page) order by community,house_no,ref) from page),'[]')) into v;
  return v;
end $$;

create function public.prb_review_add_v294(p_kind text,p_ref text,p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare h public.houses%rowtype; p public.health_persons%rowtype; v_id uuid; v_note text:=btrim(coalesce(p_note,'')); v_role text:=private.current_role(); s record;
begin
  if v_role is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if length(v_note)>300 or v_note~'[0-9]([ -]?[0-9]){12}' then raise exception 'NOTE_NOT_ALLOWED' using errcode='22023'; end if;
  if p_ref~'^house:[0-9a-f-]{36}$' then select * into h from public.houses where id=substr(p_ref,7)::uuid;
  elsif p_ref~'^person:[^:]{1,20}:[0-9]{1,15}$' then
    select * into p from public.health_persons where source_pcucode=split_part(p_ref,':',2) and source_pid=split_part(p_ref,':',3)::bigint and active;
    if found then select * into h from public.houses where source_pcucode=p.house_pcucode and hcode=p.hcode; end if;
  end if;
  if h.id is null then raise exception 'NOT_FOUND' using errcode='22023'; end if;
  if p_kind in ('moved','not_found','deceased') then
    if p.source_pid is null or not private.health_can_access_person(p.source_pcucode,p.source_pid) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
  else
    select * into s from private.prb_manager_v294();
    if not s.r_all and private.community_key(h.community)<>s.r_key then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
    if not exists(select 1 from private.prb_quality_v294(s.r_all,s.r_key) q where q.kind=p_kind and q.ref=p_ref) then raise exception 'NOT_FOUND' using errcode='22023'; end if;
  end if;
  insert into private.prb_reviews_v294(kind,ref,house_id,source_pcucode,source_pid,community,community_key,note,requested_by)
  values(p_kind,p_ref,h.id,p.source_pcucode,p.source_pid,h.community,private.community_key(h.community),v_note,(select auth.uid()))
  on conflict(kind,ref) where status<>'resolved' do nothing returning id into v_id;
  if v_id is not null then insert into private.prb_review_log_v294(review_id,status,note,actor) values(v_id,'waiting',v_note,(select auth.uid())); end if;
  return jsonb_build_object('ok',true,'duplicate',v_id is null);
end $$;

create function public.prb_review_list_v294(p_status text default 'open',p_limit integer default 30,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; v_role text:=private.current_role(); v_key text:=private.community_key(private.current_community());
begin
  if v_role is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  with r as materialized (select r.* from private.prb_reviews_v294 r
    where (v_role='admin' or (v_role='staff' and coalesce(v_key,'')<>'' and r.community_key=v_key) or (v_role='user' and r.requested_by=(select auth.uid())))
      and (case when p_status='open' then r.status<>'resolved' when p_status='all' then true else r.status=p_status end)),
  page as (select r.id,r.kind,r.ref,r.house_id,h.house_no,r.community,r.note reason,r.status,r.created_at,r.updated_at,
      case when r.source_pid is not null and private.health_can_access_person(r.source_pcucode,r.source_pid) then p.display_name end display_name,
      (select coalesce(jsonb_agg(jsonb_build_object('at',l.at,'status',l.status,'note',l.note,'by',coalesce(a.display_name,'')) order by l.at),'[]') from private.prb_review_log_v294 l left join public.profiles a on a.user_id=l.actor where l.review_id=r.id) history
    from r left join public.houses h on h.id=r.house_id left join public.health_persons p on p.source_pcucode=r.source_pcucode and p.source_pid=r.source_pid
    order by r.created_at,r.id limit least(greatest(coalesce(p_limit,30),1),100) offset greatest(coalesce(p_offset,0),0))
  select jsonb_build_object('can_decide',v_role='admin','total',(select count(*) from r),'rows',coalesce((select jsonb_agg(to_jsonb(page) order by created_at,id) from page),'[]')) into v;
  return v;
end $$;

-- Member requests one has sent (or, for a chair, those of the community) with the officer's reason. Read only.
create function public.prb_member_requests_v294(p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_role text:=private.current_role(); v_key text:=private.community_key(private.current_community());
begin
  if v_role is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.status='needs_correction' desc,x.created_at desc) from (
    select r.id,r.house_id,h.house_no,h.community,r.full_name,r.status,r.review_note,r.linked_person_id is not null linked,r.created_at
    from public.household_member_requests r join public.houses h on h.id=r.house_id
    where r.submitted_by=(select auth.uid()) or (v_role='staff' and coalesce(v_key,'')<>'' and private.community_key(h.community)=v_key)
    order by r.status='needs_correction' desc,r.created_at desc limit least(greatest(coalesce(p_limit,50),1),100)) x),'[]');
end $$;

-- Only an officer moves an item on, and always with a reason when it goes back or closes.
create function public.prb_review_set_v294(p_id uuid,p_status text,p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare v_note text:=btrim(coalesce(p_note,'')); v_old text;
begin
  if private.current_role() is distinct from 'admin' then raise exception 'ROLE_NOT_ALLOWED' using errcode='42501'; end if;
  if p_status not in ('checking','returned','resolved') then raise exception 'INVALID_STATUS' using errcode='22023'; end if;
  if length(v_note)>300 or v_note~'[0-9]([ -]?[0-9]){12}' then raise exception 'NOTE_NOT_ALLOWED' using errcode='22023'; end if;
  if p_status in ('returned','resolved') and length(v_note)<5 then raise exception 'REASON_REQUIRED' using errcode='22023'; end if;
  select status into v_old from private.prb_reviews_v294 where id=p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode='22023'; end if;
  if v_old='resolved' then raise exception 'ALREADY_RESOLVED' using errcode='22023'; end if;
  if v_old=p_status then return jsonb_build_object('ok',true,'changed',false); end if;
  update private.prb_reviews_v294 set status=p_status,updated_at=now() where id=p_id;
  insert into private.prb_review_log_v294(review_id,status,note,actor) values(p_id,p_status,v_note,(select auth.uid()));
  return jsonb_build_object('ok',true,'changed',true);
end $$;

------------------------------------------------------------ B3: status history of a follow-up. The follow-up itself keeps its own rules.
create table private.prb_followup_log_v294(id bigint generated always as identity primary key,followup_id uuid not null,old_status text,new_status text not null,actor uuid,at timestamptz not null default now());
create index prb_followup_log_id_v294 on private.prb_followup_log_v294(followup_id,at);
create function private.prb_followup_log_write_v294() returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- History must never stop a health record from being saved.
  begin
    insert into private.prb_followup_log_v294(followup_id,old_status,new_status,actor) values(new.id,case when tg_op='UPDATE' then old.status end,new.status,(select auth.uid()));
  exception when others then raise warning 'prb followup log skipped: %',sqlstate; end;
  return null;
end $$;
create trigger prb_followup_log_v294 after insert or update of status on public.screening_followups for each row execute function private.prb_followup_log_write_v294();

create function public.prb_followup_history_v294(p_followup_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f public.screening_followups%rowtype;
begin
  select * into f from public.screening_followups where id=p_followup_id;
  if not found or not private.health_can_access_person(f.source_pcucode,f.source_pid) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
  return jsonb_build_object('created_at',f.created_at,'status',f.status,'completed_at',f.completed_at,'rows',coalesce((select jsonb_agg(jsonb_build_object('at',l.at,'from',l.old_status,'to',l.new_status,'by',coalesce(p.display_name,'ระบบ')) order by l.at,l.id)
    from private.prb_followup_log_v294 l left join public.profiles p on p.user_id=l.actor where l.followup_id=p_followup_id),'[]'));
end $$;

alter table private.prb_reviews_v294 enable row level security;
alter table private.prb_review_log_v294 enable row level security;
alter table private.prb_followup_log_v294 enable row level security;
revoke all on private.prb_reviews_v294,private.prb_review_log_v294,private.prb_followup_log_v294 from public,anon,authenticated;
-- New functions are open to everyone until this runs, so every part ends with it.
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.proname like 'prb\_%\_v294' and n.nspname in ('public','private') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.nspname='public' then execute format('grant execute on function %s to %I',f.sig,case when f.proname='prb_admin_digest_v294' then 'service_role' else 'authenticated' end); end if;
  end loop;
end $$;
notify pgrst,'reload schema';
