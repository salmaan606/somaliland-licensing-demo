-- Scope change: the system covers licence registration (apply, evaluate, pay, licence, renew)
-- and business name reservation only. Inspection (the inspector role and monthly visits) is removed.
-- Run after 001-004. Safe to re-run.

-- Anyone still set as an inspector becomes an evaluator.
update public.profiles set role = 'evaluator' where role = 'inspector';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in (
  'owner','evaluator','field_supervisor',
  'muni_clerk','muni_officer','muni_director','ministry_officer','ministry_director','admin'));

drop function if exists public.record_visit(text, text, text);

-- Demo role picker without the inspector.
create or replace function public.set_demo_role(r text, display_name text default null) returns text
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  nm := coalesce(display_name, case r
    when 'evaluator' then 'Abdi Warsame' when 'field_supervisor' then 'Khadar Yusuf'
    when 'muni_clerk' then 'Nimco Aden' when 'muni_officer' then 'Omar Farah' when 'muni_director' then 'Director, Hargeisa Municipality'
    when 'ministry_officer' then 'Deeqa Osman' when 'ministry_director' then 'Director, Ministry of Trade'
    when 'admin' then 'System administrator' else null end);
  insert into profiles (id, role, full_name) values (auth.uid(), r, nm)
    on conflict (id) do update set role = excluded.role, full_name = excluded.full_name;
  return r;
end $$;

-- Renewal reminders come from the municipality office only.
create or replace function public.send_reminders(p_ids text[], p_kind text default 'sms')
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_role('muni_officer','muni_director','admin') then raise exception 'Not allowed to send reminders'; end if;
  insert into reminders (business_id, kind) select unnest(p_ids), p_kind;
  get diagnostics n = row_count; return n;
end $$;

-- Reset without visits.
create or replace function public.reset_demo() returns int
language plpgsql security definer set search_path = public as $$
declare d jsonb; r jsonb; t0 timestamptz := now(); n int := 0;
begin
  if auth.uid() is not null and not can_reset() then raise exception 'Only the municipality director can reset the demo'; end if;
  select data into d from seed_data;
  delete from businesses where true;   -- cascades to payments and reminders
  update settings set fees = d -> 'fees', split = 60 where id = 1;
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
  perform setval('app_seq', 26100, false);
  perform setval('lic_seq', 900, false);
  return n;
end $$;

drop table if exists public.visits;

-- The seed no longer needs its visit history.
update public.seed_data set data = jsonb_set(data, '{rows}',
  (select jsonb_agg(x - 'visits') from jsonb_array_elements(data -> 'rows') x)) where id = 1;

select 'inspection_removed' as done;
