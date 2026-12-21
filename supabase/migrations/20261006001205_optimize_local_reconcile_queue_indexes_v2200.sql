
create index if not exists member_requests_reconcile_pending_v2200
on public.household_member_requests(created_at,id)
where linked_person_id is null
  and status in ('pending','needs_correction','verified');

create index if not exists houses_field_reconcile_v2200
on public.houses(field_created_at,house_no,id)
where entry_source='field';
