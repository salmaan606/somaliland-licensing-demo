-- Somaliland e-Business & Licensing: concept demo database (Supabase / Postgres).
-- All data is fictional. Run once in the Supabase SQL editor. Safe to re-run.
-- Logins: demo visitors sign in anonymously and pick a role (no passwords).

create extension if not exists pg_trgm;

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','evaluator','inspector','municipality','ministry')),
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  fees jsonb not null,            -- { sector: { A: 400, B: 250, ... } }
  split int not null default 60   -- municipality share in %, rest to ministry
);

create table if not exists public.businesses (
  id text primary key,                         -- APP-xxxxx tracking number
  owner_id uuid references auth.users(id) on delete set null,
  name text not null,
  owner_name text not null,
  phone text not null,
  sector text not null check (sector in ('retail','food','services','pharmacy','wholesale')),
  district text not null,
  address text,
  status text not null default 'submitted' check (status in ('submitted','evaluated','licensed')),
  created_at timestamptz not null default now(),
  answers jsonb, score int, suggested text, grade text check (grade in ('A','B','C','D')),
  override_reason text, evaluator text, evaluated_at timestamptz, photos int default 0, gps jsonb,
  licence_no text unique, issued_at timestamptz, expires_at timestamptz,
  is_seed boolean not null default false
);
create index if not exists businesses_name_trgm on public.businesses using gin (lower(name) gin_trgm_ops);

create table if not exists public.payments (
  id bigserial primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  receipt text unique not null,
  amount numeric(10,2) not null,
  paid_at timestamptz not null default now(),
  method text not null check (method in ('Zaad','eDahab','Cash at desk')),
  split int not null
);

create table if not exists public.visits (
  id bigserial primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  at timestamptz not null default now(),
  by_name text not null,
  result text not null check (result in ('ok','expired','notice')),
  note text
);

create table if not exists public.reminders (
  id bigserial primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  sent_at timestamptz not null default now(),
  kind text not null
);

-- Fictional starting data, stored as offsets in seconds from "now" so a reset always looks current.
create table if not exists public.seed_data (id int primary key default 1 check (id = 1), data jsonb not null);

create sequence if not exists public.app_seq start 26100;
create sequence if not exists public.lic_seq start 900;

-- ---------- Helpers ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('evaluator','inspector','municipality','ministry'), false) $$;

create or replace function public.is_leadership() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('municipality','ministry'), false) $$;

-- Every new login (anonymous or not) gets a profile, default role "owner".
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$ begin insert into profiles (id) values (new.id) on conflict do nothing; return new; end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Row level security ----------
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.businesses enable row level security;
alter table public.payments enable row level security;
alter table public.visits enable row level security;
alter table public.reminders enable row level security;
alter table public.seed_data enable row level security;   -- no policies: not readable through the API

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select using (id = auth.uid());

drop policy if exists "settings readable" on public.settings;
create policy "settings readable" on public.settings for select using (true);
drop policy if exists "leadership edits settings" on public.settings;
create policy "leadership edits settings" on public.settings for update using (is_leadership()) with check (is_leadership());

drop policy if exists "staff or owner reads businesses" on public.businesses;
create policy "staff or owner reads businesses" on public.businesses for select using (is_staff() or owner_id = auth.uid());

drop policy if exists "staff or owner reads payments" on public.payments;
create policy "staff or owner reads payments" on public.payments for select
  using (is_staff() or exists (select 1 from businesses b where b.id = business_id and b.owner_id = auth.uid()));

drop policy if exists "staff reads visits" on public.visits;
create policy "staff reads visits" on public.visits for select using (is_staff());

drop policy if exists "staff reads reminders" on public.reminders;
create policy "staff reads reminders" on public.reminders for select using (is_staff());
-- All writes go through the functions below, which check the role and keep the rules in one place.

-- ---------- Public functions (no login needed) ----------
-- Public licence check: never returns phone numbers, owners or payments.
create or replace function public.check_licence(q text)
returns table (name text, licence_no text, sector text, district text, grade text, issued_at timestamptz, expires_at timestamptz, status text)
language sql stable security definer set search_path = public as $$
  select b.name, b.licence_no, b.sector, b.district, b.grade, b.issued_at, b.expires_at, b.status
  from businesses b
  where b.licence_no is not null and (upper(b.licence_no) = upper(trim(q)) or (length(trim(q)) >= 3 and b.name ilike '%' || trim(q) || '%'))
  order by b.name limit 10 $$;

-- Business name check: exact match blocked, similar names flagged.
create or replace function public.name_check(n text)
returns table (exact text, similar text)
language sql stable security definer set search_path = public as $$
  select (select name from businesses where lower(regexp_replace(name,'[^a-zA-Z0-9]','','g')) = lower(regexp_replace(n,'[^a-zA-Z0-9]','','g')) limit 1),
         (select name from businesses where similarity(lower(name), lower(n)) > 0.35 order by similarity(lower(name), lower(n)) desc limit 1) $$;

-- Application tracking by number: status only, no phone or owner details.
create or replace function public.track_application(app_id text)
returns table (id text, name text, sector text, district text, status text, created_at timestamptz, evaluated_at timestamptz,
               grade text, fee numeric, licence_no text, issued_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.id, b.name, b.sector, b.district, b.status, b.created_at, b.evaluated_at, b.grade,
         (s.fees -> b.sector ->> b.grade)::numeric, b.licence_no, b.issued_at, b.expires_at
  from businesses b cross join settings s
  where upper(b.id) = upper(trim(app_id)) or upper(b.licence_no) = upper(trim(app_id)) $$;

-- ---------- Logged-in functions ----------
-- Demo only: choose which role to view the system as.
create or replace function public.set_demo_role(r text, display_name text default null) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if r not in ('owner','evaluator','inspector','municipality','ministry') then raise exception 'Unknown role'; end if;
  insert into profiles (id, role, full_name) values (auth.uid(), r, display_name)
    on conflict (id) do update set role = excluded.role, full_name = coalesce(excluded.full_name, profiles.full_name);
  return r;
end $$;

-- Apply (owner online, or desk staff on the owner's behalf).
create or replace function public.submit_application(p_name text, p_owner text, p_phone text, p_sector text, p_district text, p_address text)
returns text language plpgsql security definer set search_path = public as $$
declare new_id text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from name_check(p_name) where exact is not null) then raise exception 'This business name is already registered'; end if;
  new_id := 'APP-' || nextval('app_seq');
  insert into businesses (id, owner_id, name, owner_name, phone, sector, district, address)
  values (new_id, case when is_staff() then null else auth.uid() end, trim(p_name), trim(p_owner), trim(p_phone), p_sector, p_district, p_address);
  return new_id;
end $$;

-- Evaluate: checklist answers 1-4 each; total suggests the grade; a changed grade needs a reason.
create or replace function public.record_evaluation(p_id text, p_answers jsonb, p_grade text, p_reason text, p_gps jsonb, p_photos int)
returns businesses language plpgsql security definer set search_path = public as $$
declare sc int; sug text; who text; b businesses;
begin
  if coalesce(my_role(),'') not in ('evaluator','municipality') then raise exception 'Only evaluators can grade'; end if;
  select coalesce(sum(value::int),0) into sc from jsonb_each_text(p_answers);
  sug := case when sc >= 13 then 'A' when sc >= 10 then 'B' when sc >= 7 then 'C' else 'D' end;
  if p_grade <> sug and coalesce(trim(p_reason),'') = '' then raise exception 'A reason is required when changing the suggested grade'; end if;
  select coalesce(full_name, 'Evaluator') into who from profiles where id = auth.uid();
  update businesses set answers = p_answers, score = sc, suggested = sug, grade = p_grade,
    override_reason = case when p_grade <> sug then p_reason end, evaluator = who, evaluated_at = now(),
    gps = p_gps, photos = coalesce(p_photos,0), status = case when status = 'submitted' then 'evaluated' else status end
  where id = p_id and status = 'submitted' returning * into b;
  if b.id is null then raise exception 'Application not found or already evaluated'; end if;
  return b;
end $$;

-- Pay (simulated Zaad / eDahab / cash at desk). Fee comes from settings, never from the browser.
create or replace function public.pay_licence(p_id text, p_method text)
returns payments language plpgsql security definer set search_path = public as $$
declare b businesses; s settings; fee numeric; p payments; start_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from businesses where id = p_id or licence_no = p_id for update;
  if b.id is null then raise exception 'Not found'; end if;
  if b.status = 'submitted' then raise exception 'The business has not been graded yet'; end if;
  if p_method = 'Cash at desk' and not is_staff() then raise exception 'Cash is taken at the municipal desk'; end if;
  select * into s from settings;
  fee := (s.fees -> b.sector ->> b.grade)::numeric;
  insert into payments (business_id, receipt, amount, method, split)
  values (b.id, 'RC-' || upper(substr(md5(random()::text), 1, 7)), fee, p_method, s.split) returning * into p;
  start_at := case when b.status = 'licensed' and b.expires_at > now() then b.expires_at else now() end;
  update businesses set status = 'licensed', issued_at = start_at, expires_at = start_at + interval '1 year',
    licence_no = coalesce(licence_no, 'HGL-' || to_char(now(),'YYYY') || '-' || lpad(nextval('lic_seq')::text, 4, '0'))
  where id = b.id;
  return p;
end $$;

-- Monthly inspection visit (field app).
create or replace function public.record_visit(p_id text, p_result text, p_note text default null)
returns visits language plpgsql security definer set search_path = public as $$
declare v visits; who text;
begin
  if coalesce(my_role(),'') not in ('inspector','evaluator','municipality') then raise exception 'Only inspectors can record visits'; end if;
  select coalesce(full_name, 'Inspector') into who from profiles where id = auth.uid();
  insert into visits (business_id, by_name, result, note)
  select id, who, p_result, p_note from businesses where id = p_id or licence_no = p_id returning * into v;
  return v;
end $$;

-- Renewal reminders (SMS is simulated; this records that one was sent).
create or replace function public.send_reminders(p_ids text[], p_kind text default 'sms')
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_staff() then raise exception 'Staff only'; end if;
  insert into reminders (business_id, kind) select unnest(p_ids), p_kind;
  get diagnostics n = row_count; return n;
end $$;

-- Restore the fictional starting data, with dates relative to today.
create or replace function public.reset_demo() returns int
language plpgsql security definer set search_path = public as $$
declare d jsonb; r jsonb; t0 timestamptz := now(); n int := 0;
  ts_of jsonb;
begin
  if auth.uid() is not null and not is_leadership() then raise exception 'Only leadership can reset the demo'; end if;
  select data into d from seed_data;
  delete from businesses where true;   -- cascades to payments, visits, reminders
  update settings set fees = d -> 'fees', split = 60 where id = 1;
  if not found then insert into settings (fees, split) values (d -> 'fees', 60); end if;
  for r in select * from jsonb_array_elements(d -> 'rows') loop
    insert into businesses (id, name, owner_name, phone, sector, district, address, status, created_at, answers, score, suggested, grade,
      override_reason, evaluator, evaluated_at, photos, licence_no, issued_at, expires_at, is_seed)
    values (r->>'id', r->>'name', r->>'owner_name', r->>'phone', r->>'sector', r->>'district', r->>'address', r->>'status',
      t0 + make_interval(secs => (r->>'created')::float8), r->'answers', (r->>'score')::int, r->>'suggested', r->>'grade',
      r->>'override_reason', r->>'evaluator', t0 + make_interval(secs => (r->>'evaluated')::float8), coalesce((r->>'photos')::int,0),
      case when r->>'licence_no' is not null then 'HGL-' || to_char(t0 + make_interval(secs => (r->'payments'->0->>'at')::float8),'YYYY') || '-' || right(r->>'licence_no',4) end,
      t0 + make_interval(secs => (r->>'issued')::float8), t0 + make_interval(secs => (r->>'expires')::float8), true);
    insert into payments (business_id, receipt, amount, paid_at, method, split)
      select r->>'id', p->>'receipt', (p->>'amount')::numeric, t0 + make_interval(secs => (p->>'at')::float8), p->>'method', (p->>'split')::int
      from jsonb_array_elements(r->'payments') p;
    insert into visits (business_id, at, by_name, result)
      select r->>'id', t0 + make_interval(secs => (v->>'at')::float8), v->>'by', v->>'result'
      from jsonb_array_elements(r->'visits') v;
    n := n + 1;
  end loop;
  perform setval('app_seq', 26100, false);
  perform setval('lic_seq', 900, false);
  return n;
end $$;

-- ---------- Who may call what ----------
revoke all on function public.reset_demo() from public, anon;
grant execute on function public.check_licence(text), public.name_check(text), public.track_application(text) to anon, authenticated;
grant execute on function public.set_demo_role(text, text), public.submit_application(text,text,text,text,text,text),
  public.record_evaluation(text,jsonb,text,text,jsonb,int), public.pay_licence(text,text), public.record_visit(text,text,text),
  public.send_reminders(text[],text), public.reset_demo() to authenticated;
revoke insert, update, delete on public.businesses, public.payments, public.visits, public.reminders, public.profiles from anon, authenticated;
