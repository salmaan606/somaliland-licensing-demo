-- SEBR phase 6: real staff accounts.
-- Staff sign in with email and password. A new account asks for access and waits with no
-- staff rights until the system admin approves it and sets its level. Sensitive actions by
-- real accounts need two-step sign-in (an authenticator app code). Demo visitors are
-- anonymous accounts and keep one-click role switching while demo mode is on.

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists office text;
alter table public.profiles add column if not exists staff_status text;
alter table public.profiles add column if not exists requested_role text;
alter table public.profiles add column if not exists requested_at timestamptz;
alter table public.profiles add column if not exists decided_by uuid;
alter table public.profiles add column if not exists decided_at timestamptz;
alter table public.profiles drop constraint if exists profiles_staff_status_check;
alter table public.profiles add constraint profiles_staff_status_check
  check (staff_status is null or staff_status in ('pending','approved','declined','disabled'));

-- Who is calling: an anonymous demo visitor or a real account, and how strongly signed in.
create or replace function public.is_anon_user() returns boolean language sql stable as
$$ select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) $$;
create or replace function public.has_aal2() returns boolean language sql stable as
$$ select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' $$;

-- Real accounts must use two-step sign-in for sensitive actions. Demo visitors are exempt.
create or replace function public.require_strong_auth() returns void language plpgsql stable as $$
begin
  if not is_anon_user() and not has_aal2() then
    raise exception 'Turn on two-step sign-in and sign in with your code to do this';
  end if;
end $$;

-- A real account asks for staff access. Name, office and the level wanted come from the
-- sign-up form (stored by Supabase Auth as user metadata).
create or replace function public.request_staff_access() returns profiles
language plpgsql security definer set search_path = public, auth as $$
declare u auth.users; p profiles; want text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if is_anon_user() then raise exception 'Staff sign in with their staff account'; end if;
  select * into u from auth.users where id = auth.uid();
  want := coalesce(u.raw_user_meta_data ->> 'requested_role', 'muni_clerk');
  if want not in ('evaluator','field_supervisor','muni_clerk','muni_officer','muni_director','ministry_officer','ministry_director') then
    want := 'muni_clerk'; end if;
  insert into profiles (id) values (auth.uid()) on conflict do nothing;
  update profiles set
    full_name = coalesce(nullif(left(trim(u.raw_user_meta_data ->> 'full_name'), 80), ''), full_name),
    office = nullif(left(trim(u.raw_user_meta_data ->> 'office'), 80), ''),
    email = u.email, requested_role = want, requested_at = now(), staff_status = 'pending'
  where id = auth.uid() and role = 'owner' and staff_status is null
  returning * into p;
  if p.id is null then select * into p from profiles where id = auth.uid(); return p; end if;
  perform audit_write('staff.requested', 'user', auth.uid()::text,
    jsonb_build_object('name', p.full_name, 'email', p.email, 'office', p.office, 'wants', want));
  return p;
end $$;

-- What the signed-in person needs to know about their own account.
create or replace function public.my_account() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('role', role, 'staff_status', staff_status, 'requested_role', requested_role,
    'email', email, 'anonymous', is_anon_user(), 'aal2', has_aal2())
  from profiles where id = auth.uid() $$;

-- The admin approves (with a level) or declines a request.
create or replace function public.decide_staff_request(p_user uuid, p_role text) returns profiles
language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  if not has_role('admin') then raise exception 'Only the system admin can change roles'; end if;
  perform require_strong_auth();
  if p_user = auth.uid() then raise exception 'You cannot change your own level'; end if;
  if p_role is not null and p_role not in ('evaluator','field_supervisor','muni_clerk','muni_officer','muni_director',
    'ministry_officer','ministry_director','admin') then raise exception 'Unknown level'; end if;
  update profiles set role = coalesce(p_role, 'owner'), staff_status = case when p_role is null then 'declined' else 'approved' end,
    decided_by = auth.uid(), decided_at = now()
  where id = p_user and staff_status = 'pending' returning * into p;
  if p.id is null then raise exception 'No request waiting for this person'; end if;
  perform audit_write(case when p_role is null then 'staff.declined' else 'staff.approved' end, 'user', p_user::text,
    jsonb_build_object('name', p.full_name, 'email', p.email, 'level', p_role));
  return p;
end $$;

-- The admin switches a staff account off (it keeps its history) or back on.
create or replace function public.set_staff_active(p_user uuid, p_active boolean, p_role text default null) returns profiles
language plpgsql security definer set search_path = public as $$
declare p profiles; old_role text;
begin
  if not has_role('admin') then raise exception 'Only the system admin can change roles'; end if;
  perform require_strong_auth();
  if p_user = auth.uid() then raise exception 'You cannot change your own level'; end if;
  select role into old_role from profiles where id = p_user;
  if p_active then
    update profiles set role = coalesce(p_role, requested_role, 'muni_clerk'), staff_status = 'approved', decided_by = auth.uid(), decided_at = now()
    where id = p_user and staff_status = 'disabled' returning * into p;
  else
    update profiles set requested_role = role, role = 'owner', staff_status = 'disabled', decided_by = auth.uid(), decided_at = now()
    where id = p_user and staff_status = 'approved' returning * into p;
  end if;
  if p.id is null then raise exception 'User not found'; end if;
  perform audit_write(case when p_active then 'staff.enabled' else 'staff.disabled' end, 'user', p_user::text,
    jsonb_build_object('name', p.full_name, 'email', p.email, 'from', old_role, 'to', p.role));
  return p;
end $$;

-- Staff list for the admin: real accounts only, waiting requests first.
create or replace function public.staff_directory() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare out jsonb; demo int;
begin
  if not has_role('admin') then raise exception 'Only the system admin can change roles'; end if;
  select coalesce(jsonb_agg(x order by x.ord, x.created_at desc), '[]'::jsonb) into out from (
    select p.id, p.full_name, coalesce(p.email, u.email) email, p.office, p.role, p.staff_status, p.requested_role,
      p.requested_at, p.decided_at, u.last_sign_in_at, p.created_at,
      exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified') two_step,
      case p.staff_status when 'pending' then 0 when 'approved' then 1 when 'disabled' then 2 else 3 end ord
    from profiles p join auth.users u on u.id = p.id
    where not coalesce(u.is_anonymous, false) and (p.staff_status is not null or p.role <> 'owner')
    limit 300) x;
  select count(*) into demo from profiles p join auth.users u on u.id = p.id
    where coalesce(u.is_anonymous, false) and p.role <> 'owner' and u.last_sign_in_at > now() - interval '30 days';
  return jsonb_build_object('staff', out, 'demo_visitors', demo);
end $$;

grant execute on function public.request_staff_access(), public.my_account(), public.decide_staff_request(uuid,text),
  public.set_staff_active(uuid,boolean,text), public.staff_directory() to authenticated;
revoke all on function public.request_staff_access(), public.my_account(), public.decide_staff_request(uuid,text),
  public.set_staff_active(uuid,boolean,text), public.staff_directory() from anon;

-- Patch existing functions:
--  * set_demo_role: only anonymous demo visitors can switch roles; real accounts get their level from the admin.
--  * admin_set_role, set_licence_status, update_settings: real accounts need two-step sign-in.
do $$
declare d text; f text;
begin
  d := pg_get_functiondef('public.set_demo_role(text,text)'::regprocedure);
  if position('is_anon_user()' in d) = 0 then
    d := replace(d, 'if auth.uid() is null then raise exception ''Sign in first''; end if;',
      'if auth.uid() is null then raise exception ''Sign in first''; end if;
  if not is_anon_user() then raise exception ''Real accounts get their level from the system admin''; end if;');
    execute d;
  end if;
  foreach f in array array['public.admin_set_role(uuid,text,text)', 'public.set_licence_status(text,text,text)',
    'public.update_settings(jsonb,integer,numeric)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('require_strong_auth()' in d) = 0 then
      d := regexp_replace(d, '\nbegin\n', E'\nbegin\n  perform require_strong_auth();\n');
      execute d;
    end if;
  end loop;
end $$;

-- Staff can be found by the audit log labels.
select 'ok' as staff_accounts;
