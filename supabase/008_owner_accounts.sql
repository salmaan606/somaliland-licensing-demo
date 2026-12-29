-- Phase 2 of the buyer review: owner accounts by phone.
-- An owner proves they hold a phone number with a one-time code. From then on, on any device,
-- they see every application, licence, name reservation and receipt registered to that number,
-- including ones the municipal desk entered for them.
-- In demo mode the code is returned to the browser and shown as an on-screen SMS.
-- In a real installation it goes out through the SMS gateway and is never returned.
-- Run after 007. Safe to re-run.

alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists phone_verified_at timestamptz;

create table if not exists public.owner_otps (
  id bigserial primary key,
  phone_key text not null,
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts int not null default 0,
  used boolean not null default false,
  requested_by uuid
);
create index if not exists owner_otps_phone on public.owner_otps (phone_key, created_at desc);
alter table public.owner_otps enable row level security;   -- no policies: never readable through the API
revoke all on public.owner_otps from anon, authenticated;

-- 063 453 8021, +252 63 4538021 and 0634538021 are the same number.
create or replace function public.phone_key(v text) returns text language sql immutable as $$
  select case when d like '252%' then '0' || substr(d, 4) when d ~ '^6' then '0' || d else d end
  from (select regexp_replace(coalesce(v,''), '[^0-9]', '', 'g') d) x $$;

create or replace function public.my_phone_key() returns text
language sql stable security definer set search_path = public as $$
  select phone_key(phone) from profiles where id = auth.uid() and phone_verified_at is not null and role = 'owner' $$;

create or replace function public.is_mine(o uuid, ph text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(o = auth.uid(), false) or coalesce(phone_key(ph) = my_phone_key(), false) $$;

-- Step 1: ask for a code.
create or replace function public.request_otp(p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; code text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_role() is distinct from 'owner' then raise exception 'Staff sign in with their staff account'; end if;
  k := phone_key(require_phone(p_phone));
  if (select count(*) from owner_otps where phone_key = k and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Too many codes requested. Try again in 10 minutes'; end if;
  code := lpad((floor(random() * 1000000))::int::text, 6, '0');
  insert into owner_otps (phone_key, code_hash, expires_at, requested_by)
  values (k, encode(sha256(convert_to(k || ':' || code, 'UTF8')), 'hex'), now() + interval '5 minutes', auth.uid());
  -- A real installation hands the code to the SMS gateway here and returns only "sent".
  return jsonb_build_object('sent', true, 'phone', require_phone(p_phone), 'demo_code', case when demo_on() then code end);
end $$;

-- Step 2: prove it. Five wrong tries and the code is dead.
create or replace function public.verify_otp(p_phone text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; o owner_otps; pretty text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  pretty := require_phone(p_phone); k := phone_key(pretty);
  select * into o from owner_otps where phone_key = k and not used and expires_at > now() order by id desc limit 1 for update;
  if o.id is null then raise exception 'The code has expired. Ask for a new one'; end if;
  if o.attempts >= 5 then raise exception 'Too many wrong tries. Ask for a new code'; end if;
  if o.code_hash <> encode(sha256(convert_to(k || ':' || trim(coalesce(p_code,'')), 'UTF8')), 'hex') then
    update owner_otps set attempts = attempts + 1 where id = o.id;
    raise exception 'That code is not right'; end if;
  update owner_otps set used = true where id = o.id;
  insert into profiles (id, role, phone, phone_verified_at) values (auth.uid(), 'owner', pretty, now())
    on conflict (id) do update set phone = excluded.phone, phone_verified_at = excluded.phone_verified_at, role = 'owner';
  perform audit_write('owner.signed_in', 'phone', pretty, '{}'::jsonb);
  return jsonb_build_object('phone', pretty,
    'businesses', (select count(*) from businesses where phone_key(phone) = k),
    'names', (select count(*) from name_reservations where phone_key(phone) = k));
end $$;

create or replace function public.owner_sign_out() returns void
language sql security definer set search_path = public as $$
  update profiles set phone = null, phone_verified_at = null where id = auth.uid() and role = 'owner' $$;

-- Reading rules: an owner sees what belongs to their verified phone.
drop policy if exists "staff or owner reads businesses" on public.businesses;
create policy "staff or owner reads businesses" on public.businesses for select using (is_staff() or is_mine(owner_id, phone));
drop policy if exists "staff or owner reads payments" on public.payments;
create policy "staff or owner reads payments" on public.payments for select using (is_staff()
  or exists (select 1 from businesses b where b.id = business_id and is_mine(b.owner_id, b.phone))
  or exists (select 1 from name_reservations r where r.id = reservation_id and is_mine(r.owner_id, r.phone)));
drop policy if exists "staff or owner reads names" on public.name_reservations;
create policy "staff or owner reads names" on public.name_reservations for select using (is_staff() or is_mine(owner_id, phone));

-- The same rule inside the functions that check ownership.
do $$
declare f text; d text;
begin
  foreach f in array array['public.registration_snapshot()', 'public.name_held(text,text)', 'public.pay_reservation(text,text)',
    'public.cancel_reservation(text)', 'public.submit_application(text,text,text,text,text,text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    d := replace(d, 'b.owner_id = auth.uid()', 'is_mine(b.owner_id, b.phone)');
    d := replace(d, 'r.owner_id is distinct from auth.uid()', 'not is_mine(r.owner_id, r.phone)');
    d := replace(d, 'owner_id is distinct from auth.uid()', 'not is_mine(owner_id, phone)');
    d := replace(d, 'r.owner_id = auth.uid()', 'is_mine(r.owner_id, r.phone)');
    d := replace(d, 'owner_id = auth.uid() and norm_name', 'is_mine(owner_id, phone) and norm_name');
    execute d;
  end loop;
end $$;

-- Demo: one example owner with a licence due for renewal, an application waiting for payment,
-- one waiting for evaluation and a reserved name, all on 063 400 0001.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.reset_demo()'::regprocedure);
  if position('063 400 0001' in d) = 0 then
    d := replace(d, 'perform set_config(''sebr.resetting'', ''off'', true);',
      'update businesses set phone = ''063 400 0001'', owner_name = ''Hodan Warsame''
  where id in ((select id from businesses where status = ''licensed'' and suspended_status is null and expires_at between t0 and t0 + interval ''30 days'' order by id limit 1),
               (select id from businesses where status = ''evaluated'' and override_status is distinct from ''pending'' order by id limit 1),
               (select id from businesses where status = ''submitted'' order by id limit 1));
  update name_reservations set phone = ''063 400 0001'', owner_name = ''Hodan Warsame'' where id = ''NAM-5002'';
  perform set_config(''sebr.resetting'', ''off'', true);');
    execute d;
  end if;
end $$;

grant execute on function public.request_otp(text), public.verify_otp(text,text), public.owner_sign_out() to authenticated;
revoke all on function public.request_otp(text), public.verify_otp(text,text), public.owner_sign_out() from anon;

select reset_demo() as businesses, (select count(*) from businesses where phone = '063 400 0001') as demo_owner_businesses;
