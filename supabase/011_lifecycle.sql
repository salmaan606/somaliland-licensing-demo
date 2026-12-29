-- SEBR phase 8: the full life of a licence and a name.
--  * An application can be sent back to the owner for corrections (with a reason) and resubmitted,
--    or refused outright by an officer or director.
--  * A licensed business can ask to change its address or transfer to a new owner; an officer approves.
--  * An owner can close their business, which ends the licence (shown on the public check).
--  * A reserved name can be extended once by 30 days.

alter table public.businesses drop constraint if exists businesses_status_check;
alter table public.businesses add constraint businesses_status_check
  check (status in ('submitted','evaluated','licensed','returned','rejected'));
alter table public.businesses add column if not exists return_reason text;
alter table public.businesses add column if not exists returned_at timestamptz;
alter table public.businesses add column if not exists returned_by text;
alter table public.businesses add column if not exists resubmitted_at timestamptz;
alter table public.businesses drop constraint if exists businesses_suspended_status_check;
alter table public.businesses add constraint businesses_suspended_status_check
  check (suspended_status in ('suspended','revoked','closed'));
alter table public.name_reservations add column if not exists extended_at timestamptz;

create sequence if not exists chg_seq start 7100;
create table if not exists public.change_requests (
  id text primary key default 'CHG-' || nextval('chg_seq'),
  business_id text not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('address','transfer')),
  old_values jsonb not null default '{}',
  new_values jsonb not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by uuid default auth.uid(),
  requested_role text,
  decided_by uuid,
  decided_name text,
  decision_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.change_requests enable row level security;
drop policy if exists chg_read on public.change_requests;
create policy chg_read on public.change_requests for select to authenticated using (
  coalesce(my_role(), 'owner') <> 'owner'
  or exists (select 1 from businesses b where b.id = business_id and is_mine(b.owner_id, b.phone)));
grant select on public.change_requests to authenticated;

-- ---------- Send back, resubmit, refuse ----------
create or replace function public.return_application(p_id text, p_reason text) returns businesses
language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  if not has_role('evaluator','field_supervisor','muni_officer','muni_director') then raise exception 'Not allowed'; end if;
  p_reason := require_text(p_reason, 'Reason', 10, 500);
  update businesses set status = 'returned', return_reason = p_reason, returned_at = now(),
    returned_by = (select full_name from profiles where id = auth.uid())
  where id = p_id and status = 'submitted' returning * into b;
  if b.id is null then raise exception 'Only applications waiting for evaluation can be sent back'; end if;
  perform audit_write('application.returned', 'business', p_id, jsonb_build_object('name', b.name, 'reason', p_reason));
  return b;
end $$;

create or replace function public.resubmit_application(p_id text, p_owner text, p_sector text, p_district text, p_address text)
returns businesses language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  select * into b from businesses where id = p_id;
  if b.id is null then raise exception 'Application not found'; end if;
  if not (is_mine(b.owner_id, b.phone) or has_role('muni_clerk','muni_officer','muni_director')) then raise exception 'Not allowed'; end if;
  if b.status <> 'returned' then raise exception 'This application was not sent back'; end if;
  p_owner := require_text(p_owner, 'Owner''s name', 3, 80);
  p_address := require_text(p_address, 'Address', 3, 160);
  p_district := require_district(p_district);
  if not exists (select 1 from settings where fees ? p_sector) then raise exception 'Unknown business type'; end if;
  update businesses set owner_name = p_owner, sector = p_sector, district = p_district, address = p_address,
    status = 'submitted', resubmitted_at = now()
  where id = p_id returning * into b;
  perform audit_write('application.resubmitted', 'business', p_id, jsonb_build_object('name', b.name));
  return b;
end $$;

create or replace function public.reject_application(p_id text, p_reason text) returns businesses
language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  if not has_role('muni_officer','muni_director') then raise exception 'Only an officer or director can refuse an application'; end if;
  p_reason := require_text(p_reason, 'Reason', 10, 500);
  update businesses set status = 'rejected', return_reason = p_reason, returned_at = now(),
    returned_by = (select full_name from profiles where id = auth.uid())
  where id = p_id and status in ('submitted','returned','evaluated') returning * into b;
  if b.id is null then raise exception 'Only open applications can be refused'; end if;
  perform audit_write('application.rejected', 'business', p_id, jsonb_build_object('name', b.name, 'reason', p_reason));
  return b;
end $$;

-- ---------- Change of address, transfer of ownership ----------
create or replace function public.request_change(p_id text, p_kind text, p_values jsonb) returns change_requests
language plpgsql security definer set search_path = public as $$
declare b businesses; c change_requests; nv jsonb; ov jsonb;
begin
  select * into b from businesses where id = p_id;
  if b.id is null or b.licence_no is null then raise exception 'Licence not found'; end if;
  if not (is_mine(b.owner_id, b.phone) or has_role('muni_clerk','muni_officer','muni_director')) then raise exception 'Not allowed'; end if;
  if b.suspended_status is not null then raise exception 'This licence is %. Contact the municipality.', b.suspended_status; end if;
  if exists (select 1 from change_requests where business_id = p_id and status = 'pending') then
    raise exception 'A change for this licence is already waiting for approval'; end if;
  if p_kind = 'address' then
    nv := jsonb_build_object('district', require_district(p_values ->> 'district'),
      'address', require_text(p_values ->> 'address', 'Address', 3, 160));
    ov := jsonb_build_object('district', b.district, 'address', b.address);
  elsif p_kind = 'transfer' then
    nv := jsonb_build_object('owner_name', require_text(p_values ->> 'owner_name', 'New owner''s name', 3, 80),
      'phone', require_phone(p_values ->> 'phone'));
    ov := jsonb_build_object('owner_name', b.owner_name, 'phone', b.phone);
  else raise exception 'Unknown change'; end if;
  insert into change_requests (business_id, kind, old_values, new_values, requested_role)
  values (p_id, p_kind, ov, nv, my_role()) returning * into c;
  perform audit_write('change.requested', 'business', p_id, jsonb_build_object('name', b.name, 'kind', p_kind, 'ref', c.id));
  return c;
end $$;

create or replace function public.decide_change(p_req text, p_approve boolean, p_note text default null) returns change_requests
language plpgsql security definer set search_path = public as $$
declare c change_requests; b businesses;
begin
  if not has_role('muni_officer','muni_director') then raise exception 'Only an officer or director can approve changes'; end if;
  select * into c from change_requests where id = p_req for update;
  if c.id is null or c.status <> 'pending' then raise exception 'No change waiting with this reference'; end if;
  if c.requested_by = auth.uid() and c.requested_role = my_role() then raise exception 'Someone else must approve a change you entered'; end if;
  if not p_approve then p_note := require_text(p_note, 'Reason', 10, 500); end if;
  if p_approve then
    if c.kind = 'address' then
      update businesses set district = c.new_values ->> 'district', address = c.new_values ->> 'address' where id = c.business_id;
    else
      update businesses set owner_name = c.new_values ->> 'owner_name', phone = c.new_values ->> 'phone', owner_id = null
      where id = c.business_id;
    end if;
  end if;
  update change_requests set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(),
    decided_name = (select full_name from profiles where id = auth.uid()), decision_note = nullif(trim(p_note), ''), decided_at = now()
  where id = p_req returning * into c;
  select * into b from businesses where id = c.business_id;
  perform audit_write(case when p_approve then 'change.approved' else 'change.rejected' end, 'business', c.business_id,
    jsonb_build_object('name', b.name, 'kind', c.kind, 'ref', c.id));
  return c;
end $$;

-- ---------- Closing a business ----------
create or replace function public.close_business(p_id text, p_reason text) returns businesses
language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  select * into b from businesses where id = p_id;
  if b.id is null or b.licence_no is null then raise exception 'Licence not found'; end if;
  if not (is_mine(b.owner_id, b.phone) or has_role('muni_clerk','muni_officer','muni_director')) then raise exception 'Not allowed'; end if;
  if b.suspended_status = 'revoked' then raise exception 'This licence is revoked. Contact the municipality.'; end if;
  p_reason := require_text(p_reason, 'Reason', 3, 300);
  update businesses set suspended_status = 'closed', suspended_reason = 'Closed by the owner: ' || p_reason,
    suspended_at = now(), suspended_by = auth.uid()
  where id = p_id returning * into b;
  return b;
end $$;

-- ---------- Extend a name reservation once ----------
create or replace function public.extend_reservation(p_id text) returns name_reservations
language plpgsql security definer set search_path = public as $$
declare r name_reservations;
begin
  select * into r from name_reservations where id = p_id for update;
  if r.id is null then raise exception 'Reservation not found'; end if;
  if not (is_mine(r.owner_id, r.phone) or has_role('muni_clerk','muni_officer','muni_director')) then raise exception 'Not your reservation'; end if;
  if r.status <> 'reserved' or r.expires_at < now() then raise exception 'This reservation is not active'; end if;
  if r.extended_at is not null then raise exception 'A name can be extended only once'; end if;
  if r.expires_at > now() + interval '10 days' then raise exception 'You can extend in the last 10 days of the reservation'; end if;
  update name_reservations set expires_at = expires_at + interval '30 days', extended_at = now() where id = p_id returning * into r;
  perform audit_write('name.extended', 'name', p_id, jsonb_build_object('name', r.name, 'until', r.expires_at));
  return r;
end $$;

grant execute on function public.return_application(text,text), public.resubmit_application(text,text,text,text,text),
  public.reject_application(text,text), public.request_change(text,text,jsonb), public.decide_change(text,boolean,text),
  public.close_business(text,text), public.extend_reservation(text) to authenticated;
revoke all on function public.return_application(text,text), public.resubmit_application(text,text,text,text,text),
  public.reject_application(text,text), public.request_change(text,text,jsonb), public.decide_change(text,boolean,text),
  public.close_business(text,text), public.extend_reservation(text) from anon;

-- Audit: suspension trigger already logs 'licence.closed' through suspended_status. Name extension label added in the app.

-- Owner's own view (registration snapshot) and tracking by reference carry the new fields.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.registration_snapshot()'::regprocedure);
  if position('returnReason' in d) = 0 then
    d := replace(d, '''suspendedStatus'', b.suspended_status,',
      '''suspendedStatus'', b.suspended_status, ''returnReason'', case when is_mine(b.owner_id, b.phone) then b.return_reason end,');
    execute d;
  end if;
end $$;

-- Demo data: one application sent back for a correction, one pending address change.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.reset_demo()'::regprocedure);
  if position('return_reason' in d) = 0 then
    d := replace(d, 'perform set_config(''sebr.resetting'', ''off'', true);',
      'update businesses set status = ''returned'', return_reason = ''The address is not clear. Please add the street name and a nearby landmark.'',
    returned_at = now() - interval ''1 day'', returned_by = ''Abdi Warsame''
    where id = (select id from businesses where status = ''submitted'' and phone <> ''063 400 0001'' order by created_at limit 1);
  insert into change_requests (business_id, kind, old_values, new_values, requested_role, created_at)
    select id, ''address'', jsonb_build_object(''district'', district, ''address'', address),
      jsonb_build_object(''district'', district, ''address'', ''Opposite the new Dahabshiil branch''), ''owner'', now() - interval ''2 days''
    from businesses where status = ''licensed'' and suspended_status is null and expires_at > now() + interval ''90 days'' order by created_at limit 1;
  perform set_config(''sebr.resetting'', ''off'', true);');
    execute d;
  end if;
end $$;

select reset_demo() as businesses, (select count(*) from change_requests) as changes;
