-- Phase 1 of the buyer review: trust and integrity.
--   * Demo mode: one-click role switching and demo reset only work while settings.demo_mode is on.
--     A real installation turns it off, and then roles can only be given by the system admin.
--   * Audit log: every important change is written to a hash-chained log that nobody can edit or delete.
--   * Separation of duties: a supervisor can't approve a grade change they made themselves.
--   * Cash accountability: each payment records who took it.
--   * Privacy: the public sees licensed businesses only; applicants see their own.
--   * Licences can be suspended or revoked; receipts can be checked publicly.
--   * Input is validated in the database; renewal opens 60 days before expiry.
-- Run after 006. Safe to re-run.

-- ---------- Columns ----------
alter table public.settings add column if not exists demo_mode boolean not null default true;
alter table public.businesses add column if not exists evaluated_by uuid;
alter table public.businesses add column if not exists evaluated_role text;
alter table public.businesses add column if not exists suspended_status text check (suspended_status in ('suspended','revoked'));
alter table public.businesses add column if not exists suspended_reason text;
alter table public.businesses add column if not exists suspended_at timestamptz;
alter table public.businesses add column if not exists suspended_by text;
alter table public.payments add column if not exists taken_by uuid;
alter table public.payments add column if not exists taken_by_name text;

-- ---------- Audit log ----------
create table if not exists public.audit_log (
  id bigserial primary key,
  at timestamptz not null,
  actor uuid,
  actor_name text,
  actor_role text,
  action text not null,
  entity text,
  entity_id text,
  details jsonb,
  prev_hash text,
  hash text not null
);
create index if not exists audit_log_entity on public.audit_log (entity_id);
alter table public.audit_log enable row level security;
drop policy if exists "leadership reads audit" on public.audit_log;
create policy "leadership reads audit" on public.audit_log for select
  using (has_role('muni_director','ministry_director','admin'));
revoke insert, update, delete, truncate on public.audit_log from anon, authenticated;

create or replace function public.audit_hash(p_prev text, p_at timestamptz, p_action text, p_id text, p_details jsonb) returns text
language sql immutable as $$
  select encode(sha256(convert_to(coalesce(p_prev,'') || '|' || to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' ||
    p_action || '|' || coalesce(p_id,'') || '|' || coalesce(p_details::text,''), 'UTF8')), 'hex') $$;

create or replace function public.audit_write(p_action text, p_entity text, p_id text, p_details jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare prev text; nm text; rl text; t timestamptz := clock_timestamp();
begin
  if coalesce(current_setting('sebr.resetting', true), '') = 'on' then return; end if;
  select full_name, role into nm, rl from profiles where id = auth.uid();
  perform pg_advisory_xact_lock(4242);
  select hash into prev from audit_log order by id desc limit 1;
  insert into audit_log (at, actor, actor_name, actor_role, action, entity, entity_id, details, prev_hash, hash)
  values (t, auth.uid(),
    coalesce(nm, case when auth.uid() is null then 'System' when rl = 'owner' then 'Business owner' else 'Unknown' end),
    rl, p_action, p_entity, p_id, p_details, prev, audit_hash(prev, t, p_action, p_id, p_details));
end $$;
revoke all on function public.audit_write(text,text,text,jsonb) from public, anon, authenticated;

-- The log can't be changed or deleted, not even by the database owner through the API.
create or replace function public.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'The audit log cannot be changed or deleted'; end $$;
drop trigger if exists audit_no_change on public.audit_log;
create trigger audit_no_change before update or delete on public.audit_log for each row execute function audit_immutable();

-- Recomputes the hash chain. True means no entry was altered, removed or inserted out of order.
create or replace function public.audit_verify() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r record; prev text := null; n int := 0;
begin
  if not has_role('muni_director','ministry_director','admin') then raise exception 'Not allowed'; end if;
  for r in select * from audit_log order by id loop
    if r.prev_hash is distinct from prev or r.hash <> audit_hash(prev, r.at, r.action, r.entity_id, r.details) then
      return jsonb_build_object('ok', false, 'broken_at', r.id, 'checked', n);
    end if;
    prev := r.hash; n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'checked', n);
end $$;

-- ---------- What gets logged ----------
create or replace function public.audit_businesses() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform audit_write('application.submitted', 'business', new.id,
      jsonb_build_object('name', new.name, 'district', new.district, 'sector', new.sector, 'at_desk', new.owner_id is null));
    return new;
  end if;
  if old.status = 'submitted' and new.status = 'evaluated' then
    perform audit_write('evaluation.recorded', 'business', new.id, jsonb_build_object('name', new.name, 'score', new.score,
      'suggested', new.suggested, 'grade', new.grade, 'reason', new.override_reason, 'gps', new.gps));
  end if;
  if old.override_status is distinct from new.override_status and new.override_status in ('accepted','rejected') then
    perform audit_write('grade_change.' || new.override_status, 'business', new.id,
      jsonb_build_object('name', new.name, 'proposed', old.grade, 'final', new.grade, 'evaluator', new.evaluator));
  end if;
  if old.assigned_to is distinct from new.assigned_to then
    perform audit_write('evaluation.assigned', 'business', new.id, jsonb_build_object('name', new.name, 'to', new.assigned_to));
  end if;
  if new.status = 'licensed' and old.expires_at is distinct from new.expires_at then
    perform audit_write(case when old.status = 'licensed' then 'licence.renewed' else 'licence.issued' end, 'business', new.id,
      jsonb_build_object('name', new.name, 'licence_no', new.licence_no, 'expires', new.expires_at));
  end if;
  if old.suspended_status is distinct from new.suspended_status then
    perform audit_write('licence.' || coalesce(new.suspended_status, 'reinstated'), 'business', new.id,
      jsonb_build_object('name', new.name, 'licence_no', new.licence_no, 'reason', new.suspended_reason));
  end if;
  return new;
end $$;
drop trigger if exists audit_businesses on public.businesses;
create trigger audit_businesses after insert or update on public.businesses for each row execute function audit_businesses();

create or replace function public.audit_payments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform audit_write('payment.received', 'payment', new.receipt, jsonb_build_object('amount', new.amount, 'method', new.method,
    'business', new.business_id, 'reservation', new.reservation_id, 'taken_by', new.taken_by_name, 'split', new.split));
  return new;
end $$;
drop trigger if exists audit_payments on public.payments;
create trigger audit_payments after insert on public.payments for each row execute function audit_payments();

create or replace function public.audit_settings() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.fees is distinct from new.fees then perform audit_write('settings.fees_changed', 'settings', '1', jsonb_build_object('from', old.fees, 'to', new.fees)); end if;
  if old.split is distinct from new.split then perform audit_write('settings.split_changed', 'settings', '1', jsonb_build_object('from', old.split, 'to', new.split)); end if;
  if old.name_fee is distinct from new.name_fee then perform audit_write('settings.name_fee_changed', 'settings', '1', jsonb_build_object('from', old.name_fee, 'to', new.name_fee)); end if;
  if old.demo_mode is distinct from new.demo_mode then perform audit_write('settings.demo_mode', 'settings', '1', jsonb_build_object('on', new.demo_mode)); end if;
  return new;
end $$;
drop trigger if exists audit_settings on public.settings;
create trigger audit_settings after update on public.settings for each row execute function audit_settings();

create or replace function public.audit_names() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform audit_write('name.reserved', 'name', new.id, jsonb_build_object('name', new.name, 'at_desk', new.by_desk));
  elsif old.status is distinct from new.status then
    perform audit_write('name.' || case new.status when 'reserved' then 'paid' else new.status end, 'name', new.id,
      jsonb_build_object('name', new.name, 'business', new.business_id));
  end if;
  return new;
end $$;
drop trigger if exists audit_names on public.name_reservations;
create trigger audit_names after insert or update on public.name_reservations for each row execute function audit_names();

-- ---------- Validation helpers ----------
create or replace function public.require_text(v text, label text, min_len int, max_len int) returns text
language plpgsql immutable as $$
begin
  if v is null or length(trim(v)) < min_len then raise exception '% is too short', label; end if;
  if length(trim(v)) > max_len then raise exception '% is too long (at most % characters)', label, max_len; end if;
  return trim(v);
end $$;

-- Somaliland mobile numbers: 063 / 065 / 066 / 067 / 068 followed by 7 digits (spaces allowed, +252 optional).
create or replace function public.require_phone(v text) returns text
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(v,''), '[^0-9]', '', 'g');
begin
  if d like '252%' then d := '0' || substr(d, 4); end if;
  if d !~ '^0?6[35678][0-9]{7}$' then raise exception 'Enter a Somaliland mobile number, for example 063 4xx xxxx'; end if;
  if left(d, 1) <> '0' then d := '0' || d; end if;
  return substr(d, 1, 3) || ' ' || substr(d, 4, 3) || ' ' || substr(d, 7);
end $$;

create or replace function public.require_district(v text) returns text
language plpgsql immutable as $$
begin
  if v not in ('26 June','Ahmed Dhagah','Gacan Libaax','Ibrahim Koodbuur','Mohamed Mooge','Mohamoud Haybe','31 May') then
    raise exception 'Unknown district'; end if;
  return v;
end $$;

-- ---------- Demo mode ----------
create or replace function public.demo_on() returns boolean
language sql stable security definer set search_path = public as $$ select coalesce((select demo_mode from settings where id = 1), false) $$;

create or replace function public.set_demo_role(r text, display_name text default null) returns text
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if r <> 'owner' and not demo_on() then raise exception 'Demo mode is off: staff roles are given by the system admin'; end if;
  nm := coalesce(display_name, case r
    when 'evaluator' then 'Abdi Warsame' when 'field_supervisor' then 'Khadar Yusuf'
    when 'muni_clerk' then 'Nimco Aden' when 'muni_officer' then 'Omar Farah' when 'muni_director' then 'Director, Hargeisa Municipality'
    when 'ministry_officer' then 'Deeqa Osman' when 'ministry_director' then 'Director, Ministry of Trade'
    when 'admin' then 'System administrator' else null end);
  -- Outside demo mode an existing staff member can't downgrade themselves into a business owner by accident.
  if not demo_on() and exists (select 1 from profiles where id = auth.uid() and role <> 'owner') then
    raise exception 'Demo mode is off'; end if;
  insert into profiles (id, role, full_name) values (auth.uid(), r, nm)
    on conflict (id) do update set role = excluded.role, full_name = excluded.full_name;
  return r;
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text, p_name text default null) returns profiles
language plpgsql security definer set search_path = public as $$
declare p profiles; old_role text;
begin
  if not has_role('admin') then raise exception 'Only the system admin can change roles'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own level'; end if;
  select role into old_role from profiles where id = p_user;
  update profiles set role = p_role, full_name = coalesce(p_name, full_name) where id = p_user returning * into p;
  if p.id is null then raise exception 'User not found'; end if;
  perform audit_write('role.changed', 'user', p_user::text, jsonb_build_object('name', p.full_name, 'from', old_role, 'to', p_role));
  return p;
end $$;

-- ---------- Applying and reserving, with validation ----------
create or replace function public.submit_application(p_name text, p_owner text, p_phone text, p_sector text, p_district text, p_address text,
  p_reservation text default null)
returns text language plpgsql security definer set search_path = public as $$
declare new_id text; desk boolean := has_role('muni_clerk','muni_officer','muni_director'); r name_reservations;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_role() <> 'owner' and not desk then raise exception 'Applications are made by owners or at the municipal desk'; end if;
  p_owner := require_text(p_owner, 'Owner''s name', 3, 80);
  p_phone := require_phone(p_phone);
  p_district := require_district(p_district);
  p_address := require_text(p_address, 'Address', 3, 200);
  if p_sector not in ('retail','food','services','pharmacy','wholesale') then raise exception 'Unknown business type'; end if;
  if p_reservation is not null and trim(p_reservation) <> '' then
    select * into r from name_reservations where id = upper(trim(p_reservation)) for update;
    if r.id is null then raise exception 'Reservation not found'; end if;
    if not desk and r.owner_id is distinct from auth.uid() then raise exception 'This reservation belongs to someone else'; end if;
    if r.status <> 'reserved' or r.expires_at <= now() then raise exception 'This reservation is not active'; end if;
    p_name := r.name;
  end if;
  p_name := require_text(p_name, 'Business name', 3, 80);
  if exists (select 1 from businesses where norm_name(name) = norm_name(p_name)) or name_held(p_name, r.id) is not null then
    raise exception 'This business name is already registered or reserved'; end if;
  new_id := 'APP-' || nextval('app_seq');
  insert into businesses (id, owner_id, name, owner_name, phone, sector, district, address)
  values (new_id, case when desk then r.owner_id else auth.uid() end, p_name, p_owner, p_phone, p_sector, p_district, p_address);
  update name_reservations set status = 'used', business_id = new_id
  where (id = r.id) or (r.id is null and status = 'reserved' and expires_at > now() and owner_id = auth.uid() and norm_name(name) = norm_name(p_name));
  return new_id;
end $$;

create or replace function public.reserve_name(p_name text, p_owner text, p_phone text) returns text
language plpgsql security definer set search_path = public as $$
declare new_id text; desk boolean := has_role('muni_clerk','muni_officer','muni_director');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_role() <> 'owner' and not desk then raise exception 'Names are reserved by owners or at the municipal desk'; end if;
  p_name := require_text(p_name, 'Business name', 3, 80);
  p_owner := require_text(p_owner, 'Owner''s name', 3, 80);
  p_phone := require_phone(p_phone);
  if length(norm_name(p_name)) < 3 then raise exception 'The name is too short'; end if;
  if exists (select 1 from name_check(p_name) where exact is not null) then raise exception 'This name is already registered or reserved'; end if;
  if not desk and (select count(*) from name_reservations where owner_id = auth.uid() and status = 'unpaid') >= 3 then
    raise exception 'Pay or cancel your unpaid reservations first'; end if;
  new_id := 'NAM-' || nextval('nam_seq');
  insert into name_reservations (id, owner_id, name, owner_name, phone, by_desk)
  values (new_id, case when desk then null else auth.uid() end, p_name, p_owner, p_phone, desk);
  return new_id;
end $$;

-- ---------- Evaluation and review: no self-approval ----------
create or replace function public.record_evaluation(p_id text, p_answers jsonb, p_grade text, p_reason text, p_gps jsonb, p_photos int)
returns businesses language plpgsql security definer set search_path = public as $$
declare sc int; sug text; who text; b businesses; k text;
begin
  if not has_role('evaluator','field_supervisor') then raise exception 'Only evaluators can grade'; end if;
  if p_grade not in ('A','B','C','D') then raise exception 'Unknown grade'; end if;
  foreach k in array array['size','location','staff','stock'] loop
    if coalesce((p_answers ->> k)::int, 0) not between 1 and 4 then raise exception 'Answer all four checklist questions'; end if;
  end loop;
  select coalesce(sum(value::int),0) into sc from jsonb_each_text(p_answers) where key in ('size','location','staff','stock');
  sug := case when sc >= 13 then 'A' when sc >= 10 then 'B' when sc >= 7 then 'C' else 'D' end;
  if p_grade <> sug and length(coalesce(trim(p_reason),'')) < 10 then raise exception 'Give a reason of at least 10 characters when changing the suggested grade'; end if;
  select coalesce(full_name, 'Evaluator') into who from profiles where id = auth.uid();
  update businesses set answers = p_answers, score = sc, suggested = sug, grade = p_grade,
    override_reason = case when p_grade <> sug then left(trim(p_reason), 500) end,
    override_status = case when p_grade <> sug then 'pending' end,
    evaluator = who, evaluated_by = auth.uid(), evaluated_role = my_role(), evaluated_at = now(),
    gps = p_gps, photos = least(greatest(coalesce(p_photos,0), 0), 20), status = 'evaluated'
  where id = p_id and status = 'submitted' returning * into b;
  if b.id is null then raise exception 'Application not found or already evaluated'; end if;
  return b;
end $$;

create or replace function public.review_override(p_id text, p_accept boolean) returns businesses
language plpgsql security definer set search_path = public as $$
declare b businesses; who text;
begin
  if not has_role('field_supervisor','muni_director') then raise exception 'Only a field supervisor can review grade changes'; end if;
  select * into b from businesses where id = p_id;
  if b.evaluated_by = auth.uid() and b.evaluated_role = my_role() then
    raise exception 'You graded this business yourself, so another supervisor must review the change'; end if;
  select coalesce(full_name, 'Supervisor') into who from profiles where id = auth.uid();
  update businesses set override_status = case when p_accept then 'accepted' else 'rejected' end,
    grade = case when p_accept then grade else suggested end, override_reviewed_by = who
  where id = p_id and override_status = 'pending' returning * into b;
  if b.id is null then raise exception 'No pending grade change for this application'; end if;
  return b;
end $$;

-- ---------- Payments: who took it, renewal window, suspended licences ----------
create or replace function public.pay_licence(p_id text, p_method text)
returns payments language plpgsql security definer set search_path = public as $$
declare b businesses; s settings; fee numeric; p payments; start_at timestamptz; who text;
  desk boolean := has_role('muni_clerk','muni_officer','muni_director');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from businesses where id = upper(trim(p_id)) or licence_no = upper(trim(p_id)) for update;
  if b.id is null then raise exception 'Not found'; end if;
  if not desk and my_role() <> 'owner' then raise exception 'Payments are made by the owner or at the municipal desk'; end if;
  if p_method not in ('Zaad','eDahab','Cash at desk') then raise exception 'Unknown payment method'; end if;
  if p_method = 'Cash at desk' and not desk then raise exception 'Cash is taken at the municipal desk'; end if;
  if b.status = 'submitted' then raise exception 'The business has not been graded yet'; end if;
  if b.override_status = 'pending' then raise exception 'The grade is waiting for supervisor review'; end if;
  if b.suspended_status is not null then raise exception 'This licence is %. Contact the municipality.', b.suspended_status; end if;
  if b.status = 'licensed' and b.expires_at > now() + interval '60 days' then
    raise exception 'Renewal opens 60 days before the licence expires (%)', to_char(b.expires_at, 'DD Mon YYYY'); end if;
  select * into s from settings;
  fee := (s.fees -> b.sector ->> b.grade)::numeric;
  select full_name into who from profiles where id = auth.uid();
  insert into payments (business_id, receipt, amount, method, split, taken_by, taken_by_name)
  values (b.id, 'RC-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)), fee, p_method, s.split,
    case when desk then auth.uid() end, case when desk then coalesce(who, 'Desk') else 'Online' end) returning * into p;
  start_at := case when b.status = 'licensed' and b.expires_at > now() then b.expires_at else now() end;
  update businesses set status = 'licensed', issued_at = start_at, expires_at = start_at + interval '1 year',
    licence_no = coalesce(licence_no, 'HGL-' || to_char(now(),'YYYY') || '-' || lpad(nextval('lic_seq')::text, 4, '0'))
  where id = b.id;
  return p;
end $$;

create or replace function public.pay_reservation(p_id text, p_method text) returns name_reservations
language plpgsql security definer set search_path = public as $$
declare r name_reservations; s settings; rc text; who text; desk boolean := has_role('muni_clerk','muni_officer','muni_director');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into r from name_reservations where id = upper(trim(p_id)) for update;
  if r.id is null then raise exception 'Reservation not found'; end if;
  if not desk and r.owner_id is distinct from auth.uid() then raise exception 'Only the owner or the municipal desk can pay this'; end if;
  if r.status <> 'unpaid' then raise exception 'This reservation is already paid or closed'; end if;
  if p_method not in ('Zaad','eDahab','Cash at desk') then raise exception 'Unknown payment method'; end if;
  if p_method = 'Cash at desk' and not desk then raise exception 'Cash is taken at the municipal desk'; end if;
  if exists (select 1 from businesses where norm_name(name) = norm_name(r.name)) or name_held(r.name, r.id) is not null then
    raise exception 'Someone else registered or reserved this name first'; end if;
  select * into s from settings;
  select full_name into who from profiles where id = auth.uid();
  rc := 'RC-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
  insert into payments (reservation_id, receipt, amount, method, split, taken_by, taken_by_name)
  values (r.id, rc, s.name_fee, p_method, s.split, case when desk then auth.uid() end, case when desk then coalesce(who, 'Desk') else 'Online' end);
  update name_reservations set status = 'reserved', paid_at = now(), expires_at = now() + make_interval(days => s.name_days),
    receipt = rc, amount = s.name_fee, method = p_method
  where id = r.id returning * into r;
  return r;
end $$;

-- ---------- Suspension and revocation ----------
create or replace function public.set_licence_status(p_id text, p_status text, p_reason text default null) returns businesses
language plpgsql security definer set search_path = public as $$
declare b businesses; who text;
begin
  if not has_role('muni_director','ministry_director','admin') then raise exception 'Only a director can suspend or revoke a licence'; end if;
  if p_status is not null and p_status not in ('suspended','revoked') then raise exception 'Unknown status'; end if;
  if p_status is not null and length(coalesce(trim(p_reason),'')) < 10 then raise exception 'Give a reason of at least 10 characters'; end if;
  select coalesce(full_name, 'Director') into who from profiles where id = auth.uid();
  update businesses set suspended_status = p_status, suspended_reason = case when p_status is null then null else left(trim(p_reason), 500) end,
    suspended_at = case when p_status is null then null else now() end, suspended_by = case when p_status is null then null else who end
  where (id = p_id or licence_no = p_id) and licence_no is not null returning * into b;
  if b.id is null then raise exception 'Licence not found'; end if;
  return b;
end $$;

-- ---------- Public checks ----------
drop function if exists public.check_licence(text);
create or replace function public.check_licence(q text)
returns table (name text, licence_no text, sector text, district text, grade text, issued_at timestamptz, expires_at timestamptz,
               status text, suspended_status text, suspended_reason text)
language sql stable security definer set search_path = public as $$
  select b.name, b.licence_no, b.sector, b.district, b.grade, b.issued_at, b.expires_at, b.status, b.suspended_status, b.suspended_reason
  from businesses b
  where b.licence_no is not null and (upper(b.licence_no) = upper(trim(q)) or (length(trim(q)) >= 3 and b.name ilike '%' || trim(q) || '%'))
  order by b.name limit 10 $$;

-- A receipt number shows what it paid for, never the payer's phone.
create or replace function public.check_receipt(q text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('receipt', p.receipt, 'amount', p.amount, 'paid_at', p.paid_at, 'method', p.method,
    'for', case when p.business_id is not null then 'licence' else 'name' end,
    'name', coalesce(b.name, r.name), 'ref', coalesce(b.licence_no, b.id, r.id))
  from payments p left join businesses b on b.id = p.business_id left join name_reservations r on r.id = p.reservation_id
  where upper(p.receipt) = upper(trim(q)) limit 1 $$;

drop function if exists public.track_application(text);
create or replace function public.track_application(app_id text)
returns table (id text, name text, sector text, district text, status text, created_at timestamptz, evaluated_at timestamptz,
               grade text, fee numeric, licence_no text, issued_at timestamptz, expires_at timestamptz,
               override_status text, suspended_status text)
language sql stable security definer set search_path = public as $$
  select b.id, b.name, b.sector, b.district, b.status, b.created_at, b.evaluated_at, b.grade,
         (s.fees -> b.sector ->> b.grade)::numeric, b.licence_no, b.issued_at, b.expires_at, b.override_status, b.suspended_status
  from businesses b cross join settings s
  where upper(b.id) = upper(trim(app_id)) or upper(b.licence_no) = upper(trim(app_id)) $$;

-- Registration snapshot: licensed businesses plus the caller's own; pending applications stay private.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.registration_snapshot()'::regprocedure);
  if position('suspendedStatus' in d) = 0 then
    d := replace(d, '''mine'', b.owner_id = auth.uid(),',
      '''mine'', b.owner_id = auth.uid(), ''suspendedStatus'', b.suspended_status, ''suspendedReason'', b.suspended_reason,');
    d := replace(d, 'from businesses b), ''[]''::jsonb)', 'from businesses b where b.licence_no is not null or b.owner_id = auth.uid()), ''[]''::jsonb)');
    d := replace(d, '''nameFee'', (select name_fee from settings),', '''nameFee'', (select name_fee from settings), ''demoMode'', (select demo_mode from settings),');
    execute d;
  end if;
end $$;

-- Reset: only in demo mode; no audit entries for the bulk reload, one entry for the reset itself; one example suspension.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.reset_demo()'::regprocedure);
  if position('sebr.resetting' in d) = 0 then
    d := replace(d, 'select data into d from seed_data;',
      'if not demo_on() then raise exception ''Demo mode is off''; end if;
  perform set_config(''sebr.resetting'', ''on'', true);
  select data into d from seed_data;');
    d := replace(d, 'perform setval(''nam_seq'', 5100, false);',
      'perform setval(''nam_seq'', 5100, false);
  update businesses set suspended_status = ''suspended'', suspended_at = t0 - interval ''3 days'', suspended_by = ''Director, Hargeisa Municipality'',
    suspended_reason = ''Example: premises operating without the required health certificate.''
  where id = (select id from businesses where status = ''licensed'' and sector = ''food'' and expires_at > t0 + interval ''90 days'' order by id limit 1);
  update payments set taken_by_name = case when method = ''Cash at desk'' then (array[''Nimco Aden'',''Omar Farah''])[1 + (id % 2)::int] else ''Online'' end where true;
  perform set_config(''sebr.resetting'', ''off'', true);
  perform audit_write(''demo.reset'', ''system'', null, ''{}''::jsonb);');
    execute d;
  end if;
end $$;

grant execute on function public.check_licence(text), public.check_receipt(text), public.track_application(text) to anon, authenticated;
grant execute on function public.set_licence_status(text,text,text), public.audit_verify() to authenticated;
revoke all on function public.set_licence_status(text,text,text), public.audit_verify() from anon;
revoke all on function public.audit_hash(text,timestamptz,text,text,jsonb) from anon;

-- Existing payments get a "taken by" so the cash report has something to show.
update public.payments set taken_by_name = case when method = 'Cash at desk' then (array['Nimco Aden','Omar Farah'])[1 + (id % 2)::int] else 'Online' end
where taken_by_name is null;

select reset_demo() as businesses, (select count(*) from audit_log) as audit_entries;
