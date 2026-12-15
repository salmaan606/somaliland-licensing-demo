-- Phase B: staff roles with levels, for three apps (Registration, Field, Management).
-- Run after schema.sql and seed.sql. Safe to re-run.

-- Roles
--   Registration app: owner (business owners; not staff)
--   Field app:        evaluator, inspector, field_supervisor
--   Management app:   muni_clerk, muni_officer, muni_director, ministry_officer, ministry_director, admin
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in (
  'owner','evaluator','inspector','field_supervisor',
  'muni_clerk','muni_officer','muni_director','ministry_officer','ministry_director','admin'));

-- Grade changes are reviewed by a field supervisor; supervisors assign work to evaluators.
alter table public.businesses add column if not exists assigned_to text;
alter table public.businesses add column if not exists override_status text check (override_status in ('pending','accepted','rejected'));
alter table public.businesses add column if not exists override_reviewed_by text;
update public.businesses set override_status = 'accepted' where override_reason is not null and override_status is null;

-- Who may do what (one place, used by policies and functions)
create or replace function public.has_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() = any(roles), false) $$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() <> 'owner', false) $$;

create or replace function public.is_leadership() returns boolean
language sql stable security definer set search_path = public as
$$ select has_role('muni_director','ministry_director','admin') $$;

-- Staff directory: admins and directors see all staff; everyone sees their own profile.
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select using (id = auth.uid() or is_leadership());

-- Settings: municipality director sets fees; either director may change the split (agreed between them).
drop policy if exists "leadership edits settings" on public.settings;
revoke update on public.settings from anon, authenticated;
create or replace function public.update_settings(p_fees jsonb default null, p_split int default null) returns settings
language plpgsql security definer set search_path = public as $$
declare s settings;
begin
  if p_fees is not null and not has_role('muni_director','admin') then raise exception 'Only the municipality director can change fees'; end if;
  if p_split is not null and not has_role('muni_director','ministry_director','admin') then raise exception 'Only a director can change the split'; end if;
  if p_split is not null and (p_split < 0 or p_split > 100) then raise exception 'Split must be 0-100'; end if;
  update settings set fees = coalesce(p_fees, fees), split = coalesce(p_split, split) where id = 1 returning * into s;
  return s;
end $$;

-- Demo: pick a role to view the system as (no passwords). Gives a fictional staff name.
create or replace function public.set_demo_role(r text, display_name text default null) returns text
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  nm := coalesce(display_name, case r
    when 'evaluator' then 'Abdi Warsame' when 'inspector' then 'Hodan Ali' when 'field_supervisor' then 'Khadar Yusuf'
    when 'muni_clerk' then 'Nimco Aden' when 'muni_officer' then 'Omar Farah' when 'muni_director' then 'Director, Hargeisa Municipality'
    when 'ministry_officer' then 'Deeqa Osman' when 'ministry_director' then 'Director, Ministry of Trade'
    when 'admin' then 'System administrator' else null end);
  insert into profiles (id, role, full_name) values (auth.uid(), r, nm)
    on conflict (id) do update set role = excluded.role, full_name = excluded.full_name;
  return r;
end $$;

-- Admin: set a staff member's role (real system: staff accounts are created by the admin).
create or replace function public.admin_set_role(p_user uuid, p_role text, p_name text default null) returns profiles
language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  if not has_role('admin') then raise exception 'Only the system admin can change roles'; end if;
  update profiles set role = p_role, full_name = coalesce(p_name, full_name) where id = p_user returning * into p;
  return p;
end $$;

-- Apply: owners online, or a municipal desk clerk/officer on the owner's behalf.
create or replace function public.submit_application(p_name text, p_owner text, p_phone text, p_sector text, p_district text, p_address text)
returns text language plpgsql security definer set search_path = public as $$
declare new_id text; desk boolean := has_role('muni_clerk','muni_officer','muni_director');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if my_role() <> 'owner' and not desk then raise exception 'Applications are made by owners or at the municipal desk'; end if;
  if exists (select 1 from name_check(p_name) where exact is not null) then raise exception 'This business name is already registered'; end if;
  new_id := 'APP-' || nextval('app_seq');
  insert into businesses (id, owner_id, name, owner_name, phone, sector, district, address)
  values (new_id, case when desk then null else auth.uid() end, trim(p_name), trim(p_owner), trim(p_phone), p_sector, p_district, p_address);
  return new_id;
end $$;

-- Evaluate: evaluators and field supervisors. A changed grade goes to the supervisor for review.
create or replace function public.record_evaluation(p_id text, p_answers jsonb, p_grade text, p_reason text, p_gps jsonb, p_photos int)
returns businesses language plpgsql security definer set search_path = public as $$
declare sc int; sug text; who text; b businesses;
begin
  if not has_role('evaluator','field_supervisor') then raise exception 'Only evaluators can grade'; end if;
  select coalesce(sum(value::int),0) into sc from jsonb_each_text(p_answers);
  sug := case when sc >= 13 then 'A' when sc >= 10 then 'B' when sc >= 7 then 'C' else 'D' end;
  if p_grade <> sug and coalesce(trim(p_reason),'') = '' then raise exception 'A reason is required when changing the suggested grade'; end if;
  select coalesce(full_name, 'Evaluator') into who from profiles where id = auth.uid();
  update businesses set answers = p_answers, score = sc, suggested = sug, grade = p_grade,
    override_reason = case when p_grade <> sug then p_reason end,
    override_status = case when p_grade <> sug then 'pending' end,
    evaluator = who, evaluated_at = now(), gps = p_gps, photos = coalesce(p_photos,0), status = 'evaluated'
  where id = p_id and status = 'submitted' returning * into b;
  if b.id is null then raise exception 'Application not found or already evaluated'; end if;
  return b;
end $$;

-- Field supervisor: assign an application to an evaluator, and review grade changes.
create or replace function public.assign_evaluation(p_id text, p_evaluator text) returns businesses
language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  if not has_role('field_supervisor','muni_officer','muni_director') then raise exception 'Only a supervisor can assign work'; end if;
  update businesses set assigned_to = p_evaluator where id = p_id returning * into b;
  return b;
end $$;

create or replace function public.review_override(p_id text, p_accept boolean) returns businesses
language plpgsql security definer set search_path = public as $$
declare b businesses; who text;
begin
  if not has_role('field_supervisor','muni_director') then raise exception 'Only a field supervisor can review grade changes'; end if;
  select coalesce(full_name, 'Supervisor') into who from profiles where id = auth.uid();
  update businesses set override_status = case when p_accept then 'accepted' else 'rejected' end,
    grade = case when p_accept then grade else suggested end, override_reviewed_by = who
  where id = p_id and override_status = 'pending' returning * into b;
  if b.id is null then raise exception 'No pending grade change for this application'; end if;
  return b;
end $$;

-- Pay: owners pay their own by Zaad/eDahab; the municipal desk takes cash. Fee comes from settings.
create or replace function public.pay_licence(p_id text, p_method text)
returns payments language plpgsql security definer set search_path = public as $$
declare b businesses; s settings; fee numeric; p payments; start_at timestamptz;
  desk boolean := has_role('muni_clerk','muni_officer','muni_director');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from businesses where id = p_id or licence_no = p_id for update;
  if b.id is null then raise exception 'Not found'; end if;
  if not desk and my_role() <> 'owner' then raise exception 'Payments are made by the owner or at the municipal desk'; end if;
  if b.status = 'submitted' then raise exception 'The business has not been graded yet'; end if;
  if b.override_status = 'pending' then raise exception 'The grade is waiting for supervisor review'; end if;
  if p_method = 'Cash at desk' and not desk then raise exception 'Cash is taken at the municipal desk'; end if;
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

-- Monthly visits: inspectors, evaluators and supervisors.
create or replace function public.record_visit(p_id text, p_result text, p_note text default null)
returns visits language plpgsql security definer set search_path = public as $$
declare v visits; who text;
begin
  if not has_role('inspector','evaluator','field_supervisor') then raise exception 'Only field staff can record visits'; end if;
  select coalesce(full_name, 'Inspector') into who from profiles where id = auth.uid();
  insert into visits (business_id, by_name, result, note)
  select id, who, p_result, p_note from businesses where id = p_id or licence_no = p_id returning * into v;
  return v;
end $$;

-- Renewal reminders: municipality officers and directors (and inspectors sending a payment notice).
create or replace function public.send_reminders(p_ids text[], p_kind text default 'sms')
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_role('muni_officer','muni_director','inspector','field_supervisor') then raise exception 'Not allowed to send reminders'; end if;
  insert into reminders (business_id, kind) select unnest(p_ids), p_kind;
  get diagnostics n = row_count; return n;
end $$;

-- Reset: municipality director or admin (anyone can view as them in the demo).
create or replace function public.can_reset() returns boolean
language sql stable security definer set search_path = public as $$ select has_role('muni_director','admin') $$;

do $$ begin
  -- Patch reset_demo's permission line to the new roles without repeating the whole function.
  execute replace(pg_get_functiondef('public.reset_demo()'::regprocedure),
    'not is_leadership() then raise exception ''Only leadership can reset the demo''',
    'not can_reset() then raise exception ''Only the municipality director can reset the demo''');
end $$;

grant execute on function public.update_settings(jsonb,int), public.admin_set_role(uuid,text,text),
  public.assign_evaluation(text,text), public.review_override(text,boolean) to authenticated;
revoke all on function public.update_settings(jsonb,int), public.admin_set_role(uuid,text,text),
  public.assign_evaluation(text,text), public.review_override(text,boolean) from anon;
