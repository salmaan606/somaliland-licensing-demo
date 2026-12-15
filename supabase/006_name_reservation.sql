-- Business name reservation: the second service next to licence registration.
-- An owner (or the desk on their behalf) reserves a name, pays the reservation fee by Zaad, eDahab
-- or cash at the desk, and the name is held for 30 days. Using it in a licence application marks it used.
-- Run after 005. Safe to re-run.

alter table public.settings add column if not exists name_fee numeric(10,2) not null default 25;
alter table public.settings add column if not exists name_days int not null default 30;

create sequence if not exists public.nam_seq start 5100;

create table if not exists public.name_reservations (
  id text primary key,                          -- NAM-xxxx reference
  owner_id uuid references auth.users(id) on delete set null,
  name text not null,
  owner_name text not null,
  phone text not null,
  status text not null default 'unpaid' check (status in ('unpaid','reserved','used','cancelled')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  expires_at timestamptz,
  receipt text,
  amount numeric(10,2),
  method text,
  business_id text references public.businesses(id) on delete set null,
  by_desk boolean not null default false,
  is_seed boolean not null default false
);
create index if not exists name_reservations_norm on public.name_reservations (lower(regexp_replace(name,'[^a-zA-Z0-9]','','g')));

-- Reservation fees are payments too, so they show in revenue and follow the same split.
alter table public.payments alter column business_id drop not null;
alter table public.payments add column if not exists reservation_id text references public.name_reservations(id) on delete cascade;
alter table public.payments drop constraint if exists payments_target;
alter table public.payments add constraint payments_target check (business_id is not null or reservation_id is not null);

alter table public.name_reservations enable row level security;
drop policy if exists "staff or owner reads names" on public.name_reservations;
create policy "staff or owner reads names" on public.name_reservations for select using (is_staff() or owner_id = auth.uid());
revoke insert, update, delete on public.name_reservations from anon, authenticated;

create or replace function public.norm_name(n text) returns text language sql immutable as
$$ select lower(regexp_replace(coalesce(n,''),'[^a-zA-Z0-9]','','g')) $$;

-- A name is held while it is reserved, paid and not past its 30 days.
create or replace function public.name_held(n text, except_id text default null) returns text
language sql stable security definer set search_path = public as $$
  select name from name_reservations
  where status = 'reserved' and expires_at > now() and norm_name(name) = norm_name(n)
    and id is distinct from except_id and owner_id is distinct from auth.uid()
  limit 1 $$;

-- Name check: taken by a business or held by someone else's reservation; similar names flagged.
create or replace function public.name_check(n text)
returns table (exact text, similar text)
language sql stable security definer set search_path = public as $$
  select coalesce((select name from businesses where norm_name(name) = norm_name(n) limit 1), name_held(n)),
         (select x from (
            select name x, similarity(lower(name), lower(n)) s from businesses
            union all
            select name, similarity(lower(name), lower(n)) from name_reservations where status = 'reserved' and expires_at > now()
          ) t where s > 0.35 order by s desc limit 1) $$;

-- Reserve: owners online, or the municipal desk for a walk-in. Starts unpaid.
create or replace function public.reserve_name(p_name text, p_owner text, p_phone text) returns text
language plpgsql security definer set search_path = public as $$
declare new_id text; desk boolean := has_role('muni_clerk','muni_officer','muni_director');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_role() <> 'owner' and not desk then raise exception 'Names are reserved by owners or at the municipal desk'; end if;
  if length(norm_name(p_name)) < 3 then raise exception 'The name is too short'; end if;
  if exists (select 1 from name_check(p_name) where exact is not null) then raise exception 'This name is already registered or reserved'; end if;
  if not desk and (select count(*) from name_reservations where owner_id = auth.uid() and status = 'unpaid') >= 3 then
    raise exception 'Pay or cancel your unpaid reservations first'; end if;
  new_id := 'NAM-' || nextval('nam_seq');
  insert into name_reservations (id, owner_id, name, owner_name, phone, by_desk)
  values (new_id, case when desk then null else auth.uid() end, trim(p_name), trim(p_owner), trim(p_phone), desk);
  return new_id;
end $$;

-- Pay the reservation fee: the name is then held for 30 days.
create or replace function public.pay_reservation(p_id text, p_method text) returns name_reservations
language plpgsql security definer set search_path = public as $$
declare r name_reservations; s settings; rc text; desk boolean := has_role('muni_clerk','muni_officer','muni_director');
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
  rc := 'RC-' || upper(substr(md5(random()::text), 1, 7));
  insert into payments (reservation_id, receipt, amount, method, split) values (r.id, rc, s.name_fee, p_method, s.split);
  update name_reservations set status = 'reserved', paid_at = now(), expires_at = now() + make_interval(days => s.name_days),
    receipt = rc, amount = s.name_fee, method = p_method
  where id = r.id returning * into r;
  return r;
end $$;

-- Cancel: the owner, or the desk.
create or replace function public.cancel_reservation(p_id text) returns name_reservations
language plpgsql security definer set search_path = public as $$
declare r name_reservations; desk boolean := has_role('muni_clerk','muni_officer','muni_director','admin');
begin
  select * into r from name_reservations where id = upper(trim(p_id)) for update;
  if r.id is null then raise exception 'Reservation not found'; end if;
  if not desk and r.owner_id is distinct from auth.uid() then raise exception 'Not your reservation'; end if;
  if r.status in ('used','cancelled') then raise exception 'This reservation is already closed'; end if;
  update name_reservations set status = 'cancelled' where id = r.id returning * into r;
  return r;
end $$;

-- Apply, optionally with a reserved name. The reservation is then marked used.
drop function if exists public.submit_application(text,text,text,text,text,text);
create or replace function public.submit_application(p_name text, p_owner text, p_phone text, p_sector text, p_district text, p_address text,
  p_reservation text default null)
returns text language plpgsql security definer set search_path = public as $$
declare new_id text; desk boolean := has_role('muni_clerk','muni_officer','muni_director'); r name_reservations;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_role() <> 'owner' and not desk then raise exception 'Applications are made by owners or at the municipal desk'; end if;
  if p_reservation is not null and trim(p_reservation) <> '' then
    select * into r from name_reservations where id = upper(trim(p_reservation)) for update;
    if r.id is null then raise exception 'Reservation not found'; end if;
    if not desk and r.owner_id is distinct from auth.uid() then raise exception 'This reservation belongs to someone else'; end if;
    if r.status <> 'reserved' or r.expires_at <= now() then raise exception 'This reservation is not active'; end if;
    p_name := r.name;
  end if;
  if exists (select 1 from businesses where norm_name(name) = norm_name(p_name)) or name_held(p_name, r.id) is not null then
    raise exception 'This business name is already registered or reserved'; end if;
  new_id := 'APP-' || nextval('app_seq');
  insert into businesses (id, owner_id, name, owner_name, phone, sector, district, address)
  values (new_id, case when desk then r.owner_id else auth.uid() end, trim(p_name), trim(p_owner), trim(p_phone), p_sector, p_district, p_address);
  update name_reservations set status = 'used', business_id = new_id
  where (id = r.id) or (r.id is null and status = 'reserved' and expires_at > now() and owner_id = auth.uid() and norm_name(name) = norm_name(p_name));
  return new_id;
end $$;

-- Settings: the reservation fee is set with the licence fees.
drop function if exists public.update_settings(jsonb, int);
create or replace function public.update_settings(p_fees jsonb default null, p_split int default null, p_name_fee numeric default null) returns settings
language plpgsql security definer set search_path = public as $$
declare s settings;
begin
  if (p_fees is not null or p_name_fee is not null) and not has_role('muni_director','admin') then raise exception 'Only the municipality director can change fees'; end if;
  if p_split is not null and not has_role('muni_director','ministry_director','admin') then raise exception 'Only a director can change the split'; end if;
  if p_split is not null and (p_split < 0 or p_split > 100) then raise exception 'Split must be 0-100'; end if;
  if p_name_fee is not null and p_name_fee < 0 then raise exception 'Fee cannot be negative'; end if;
  update settings set fees = coalesce(p_fees, fees), split = coalesce(p_split, split), name_fee = coalesce(p_name_fee, name_fee)
  where id = 1 returning * into s;
  return s;
end $$;

-- Reset: businesses from the seed, plus a few fictional name reservations.
create or replace function public.reset_demo() returns int
language plpgsql security definer set search_path = public as $$
declare d jsonb; r jsonb; t0 timestamptz := now(); n int := 0; x record;
begin
  if auth.uid() is not null and not can_reset() then raise exception 'Only the municipality director can reset the demo'; end if;
  select data into d from seed_data;
  delete from name_reservations where true;   -- cascades to reservation payments
  delete from businesses where true;          -- cascades to payments and reminders
  update settings set fees = d -> 'fees', split = 60, name_fee = 25, name_days = 30 where id = 1;
  if not found then insert into settings (fees, split) values (d -> 'fees', 60); end if;
  for r in select * from jsonb_array_elements(d -> 'rows') loop
    insert into businesses (id, name, owner_name, phone, sector, district, address, status, created_at, answers, score, suggested, grade,
      override_reason, override_status, evaluator, evaluated_at, photos, licence_no, issued_at, expires_at, is_seed)
    values (r->>'id', r->>'name', r->>'owner_name', r->>'phone', r->>'sector', r->>'district', r->>'address', r->>'status',
      t0 + make_interval(secs => (r->>'created')::float8), r->'answers', (r->>'score')::int, r->>'suggested', r->>'grade',
      r->>'override_reason', case when r->>'override_reason' is not null then 'accepted' end,
      r->>'evaluator', t0 + make_interval(secs => (r->>'evaluated')::float8), coalesce((r->>'photos')::int,0),
      case when r->>'licence_no' is not null then 'HGL-' || to_char(t0 + make_interval(secs => (r->'payments'->0->>'at')::float8),'YYYY') || '-' || right(r->>'licence_no',4) end,
      t0 + make_interval(secs => (r->>'issued')::float8), t0 + make_interval(secs => (r->>'expires')::float8), true);
    insert into payments (business_id, receipt, amount, paid_at, method, split)
      select r->>'id', p->>'receipt', (p->>'amount')::numeric, t0 + make_interval(secs => (p->>'at')::float8), p->>'method', (p->>'split')::int
      from jsonb_array_elements(r->'payments') p;
    n := n + 1;
  end loop;
  -- Fictional reservations: (ref, name, owner, phone, days ago created, days ago paid or null, method, cancelled)
  for x in select * from (values
    ('NAM-5001','Nuura Fashion House','Nuura Abdillahi','063 441 2207', 2, 2, 'Zaad', false),
    ('NAM-5002','Hiigsi Electronics','Mahad Cabdi','063 452 9081', 5, 5, 'eDahab', false),
    ('NAM-5003','Barwaaqo Fresh Market','Faadumo Rooble','063 418 3302', 9, 8, 'Zaad', false),
    ('NAM-5004','Dalsan Travel Agency','Ayaan Gaas','063 477 1145', 14, 14, 'Cash at desk', false),
    ('NAM-5005','Geeska Auto Parts','Ismaaciil Dool','063 409 6610', 21, 20, 'Zaad', false),
    ('NAM-5006','Sahan Tech Repairs','Liibaan Xasan','063 433 5521', 27, 27, 'eDahab', false),
    ('NAM-5007','Marwo Beauty Salon','Hamda Yuusuf','063 461 0098', 40, 39, 'Zaad', false),
    ('NAM-5008','Badweyn Fisheries','Cumar Jibriil','063 425 7743', 55, 55, 'Zaad', false),
    ('NAM-5009','Ilays Pharmacy Plus','Sagal Muuse','063 488 2219', 1, null, null, false),
    ('NAM-5010','Golis Builders Supply','Yaasiin Faarax','063 413 8876', 12, null, null, true)
  ) v(id, name, owner_name, phone, made, paid, method, cancelled) loop
    insert into name_reservations (id, name, owner_name, phone, status, created_at, paid_at, expires_at, receipt, amount, method, by_desk, is_seed)
    values (x.id, x.name, x.owner_name, x.phone,
      case when x.cancelled then 'cancelled' when x.paid is null then 'unpaid' else 'reserved' end,
      t0 - make_interval(days => x.made), t0 - make_interval(days => x.paid), t0 - make_interval(days => x.paid) + interval '30 days',
      case when x.paid is not null then 'RC-N' || right(x.id, 4) || 'A' end, case when x.paid is not null then 25 end, x.method,
      coalesce(x.method = 'Cash at desk', false), true);
    if x.paid is not null then
      insert into payments (reservation_id, receipt, amount, paid_at, method, split)
      values (x.id, 'RC-N' || right(x.id, 4) || 'A', 25, t0 - make_interval(days => x.paid), x.method, 60);
    end if;
  end loop;
  perform setval('app_seq', 26100, false);
  perform setval('lic_seq', 900, false);
  perform setval('nam_seq', 5100, false);
  return n;
end $$;

-- Registration snapshot gets the reservation fee and the caller's own reservations.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.registration_snapshot()'::regprocedure);
  if position('name_fee' in d) = 0 then
    d := replace(d, '''split'', (select split from settings),',
      '''split'', (select split from settings), ''nameFee'', (select name_fee from settings),
    ''names'', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from name_reservations r where r.owner_id = auth.uid()), ''[]''::jsonb),');
    execute d;
  end if;
end $$;

grant execute on function public.reserve_name(text,text,text), public.pay_reservation(text,text), public.cancel_reservation(text),
  public.submit_application(text,text,text,text,text,text,text), public.update_settings(jsonb,int,numeric) to authenticated;
revoke all on function public.reserve_name(text,text,text), public.pay_reservation(text,text), public.cancel_reservation(text),
  public.submit_application(text,text,text,text,text,text,text), public.update_settings(jsonb,int,numeric) from anon;
grant execute on function public.name_check(text) to anon, authenticated;
revoke all on function public.name_held(text,text) from anon;

select reset_demo() as businesses, (select count(*) from name_reservations) as names;
