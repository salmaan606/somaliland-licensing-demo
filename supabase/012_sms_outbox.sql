-- 012: SMS outbox. Every text message the system sends is written by the database itself
-- (not by the browser), in Somali and English, so staff and owners can see what was sent and when.
-- The gateway is a switch: 'demo' records messages without sending; 'live' queues them for the
-- SMS provider (Telesom / Somtel), which a small sender job would deliver.

alter table public.settings add column if not exists sms_mode text not null default 'demo' check (sms_mode in ('demo','live'));

create table if not exists public.sms_outbox (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  business_id text references public.businesses(id) on delete cascade,
  reservation_id text references public.name_reservations(id) on delete cascade,
  owner_id uuid,
  phone text not null,
  kind text not null,
  body_so text not null,
  body_en text not null,
  status text not null default 'demo' check (status in ('demo','queued','sent','failed')),
  sent_at timestamptz,
  error text
);
create index if not exists sms_outbox_created on public.sms_outbox (created_at desc);
create index if not exists sms_outbox_business on public.sms_outbox (business_id);
alter table public.sms_outbox enable row level security;

drop policy if exists sms_read on public.sms_outbox;
create policy sms_read on public.sms_outbox for select to authenticated
  using (is_staff() or is_mine(owner_id, phone));
revoke insert, update, delete on public.sms_outbox from anon, authenticated;
grant select on public.sms_outbox to authenticated;

create or replace function public.sms_queue(p_kind text, p_phone text, p_owner uuid, p_business text, p_reservation text, p_so text, p_en text)
returns void language plpgsql security definer set search_path = public as $$
declare m text;
begin
  if p_phone is null or p_phone = '' or current_setting('sebr.resetting', true) = 'on' then return; end if;
  select coalesce(sms_mode, 'demo') into m from settings where id = 1;
  insert into sms_outbox (kind, phone, owner_id, business_id, reservation_id, body_so, body_en, status)
  values (p_kind, p_phone, p_owner, p_business, p_reservation, p_so, p_en, case when m = 'live' then 'queued' else 'demo' end);
end $$;
revoke all on function public.sms_queue(text,text,uuid,text,text,text,text) from public, anon, authenticated;

create or replace function public.sms_date(t timestamptz) returns text language sql immutable as
$$ select to_char(t at time zone 'Africa/Mogadishu', 'DD/MM/YYYY') $$;

-- Applications and licences
create or replace function public.sms_on_business() returns trigger
language plpgsql security definer set search_path = public as $$
declare fee numeric;
begin
  if tg_op = 'INSERT' then
    if new.is_seed then return new; end if;
    perform sms_queue('application.received', new.phone, new.owner_id, new.id, null,
      format('%s: codsigaaga "%s" waa la helay. Qiimeeye ayaa kula soo xidhiidhi doona 2 maalmood oo shaqo gudahood.', new.id, new.name),
      format('%s: your application for "%s" was received. An evaluator will contact you within 2 working days.', new.id, new.name));
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'evaluated' then
      select (s.fees -> new.sector ->> new.grade)::numeric into fee from settings s where id = 1;
      perform sms_queue('application.graded', new.phone, new.owner_id, new.id, null,
        format('%s: "%s" waxa la siiyey heerka %s. Khidmadda sannadka: $%s. Ku bixi Zaad ama eDahab, tixraac %s.', new.id, new.name, new.grade, fee, new.id),
        format('%s: "%s" has been graded %s. Annual licence fee: $%s. Pay with Zaad or eDahab using ref %s.', new.id, new.name, new.grade, fee, new.id));
    elsif new.status = 'returned' then
      perform sms_queue('application.returned', new.phone, new.owner_id, new.id, null,
        format('%s: fadlan sax codsigaaga oo mar kale soo dir. Sababta: %s', new.id, new.return_reason),
        format('%s: please correct your application and send it again. Reason: %s', new.id, new.return_reason));
    elsif new.status = 'rejected' then
      perform sms_queue('application.rejected', new.phone, new.owner_id, new.id, null,
        format('%s: codsiga "%s" lama aqbalin. Faahfaahinta ka eeg bogga raadraaca.', new.id, new.name),
        format('%s: the application for "%s" was refused. See the tracking page for details.', new.id, new.name));
    elsif new.status = 'submitted' and old.status = 'returned' then
      perform sms_queue('application.resubmitted', new.phone, new.owner_id, new.id, null,
        format('%s: codsigaaga la saxay waa la helay.', new.id),
        format('%s: your corrected application was received.', new.id));
    end if;
  end if;

  if new.expires_at is distinct from old.expires_at and new.status = 'licensed' and new.licence_no is not null then
    perform sms_queue(case when old.status = 'licensed' then 'licence.renewed' else 'licence.issued' end, new.phone, new.owner_id, new.id, null,
      format('Lacagta waa la helay. Liisanka %s ee "%s" wuxuu shaqaynayaa ilaa %s.', new.licence_no, new.name, sms_date(new.expires_at)),
      format('Payment received. Licence %s for "%s" is valid until %s.', new.licence_no, new.name, sms_date(new.expires_at)));
  end if;

  if new.suspended_status is distinct from old.suspended_status then
    if new.suspended_status = 'suspended' then
      perform sms_queue('licence.suspended', new.phone, new.owner_id, new.id, null,
        format('Liisanka %s waa la hakiyey. Sababta: %s', coalesce(new.licence_no, new.id), new.suspended_reason),
        format('Licence %s has been suspended. Reason: %s', coalesce(new.licence_no, new.id), new.suspended_reason));
    elsif new.suspended_status = 'revoked' then
      perform sms_queue('licence.revoked', new.phone, new.owner_id, new.id, null,
        format('Liisanka %s waa la buriyey. Sababta: %s', coalesce(new.licence_no, new.id), new.suspended_reason),
        format('Licence %s has been revoked. Reason: %s', coalesce(new.licence_no, new.id), new.suspended_reason));
    elsif new.suspended_status = 'closed' then
      perform sms_queue('licence.closed', new.phone, new.owner_id, new.id, null,
        format('Ganacsiga "%s" waa la xidhay. Liisanka %s mar dambe ma shaqaynayo.', new.name, coalesce(new.licence_no, new.id)),
        format('"%s" has been closed. Licence %s is no longer valid.', new.name, coalesce(new.licence_no, new.id)));
    elsif new.suspended_status is null then
      perform sms_queue('licence.restored', new.phone, new.owner_id, new.id, null,
        format('Liisanka %s mar kale wuu shaqaynayaa.', coalesce(new.licence_no, new.id)),
        format('Licence %s is valid again.', coalesce(new.licence_no, new.id)));
    end if;
  end if;

  if new.phone is distinct from old.phone or new.owner_id is distinct from old.owner_id then
    perform sms_queue('business.transferred', old.phone, old.owner_id, new.id, null,
      format('Lahaanshaha "%s" waa la wareejiyey. Haddii aanad adigu codsan, la xidhiidh xafiiska dawladda hoose.', new.name),
      format('Ownership of "%s" has been transferred. If you did not ask for this, contact the municipality office.', new.name));
  end if;
  return new;
end $$;
drop trigger if exists businesses_sms on public.businesses;
create trigger businesses_sms after insert or update on public.businesses for each row execute function sms_on_business();

-- Name reservations
create or replace function public.sms_on_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_seed then return new; end if;
  if new.status = 'reserved' and (tg_op = 'INSERT' or old.status is distinct from 'reserved') then
    perform sms_queue('name.reserved', new.phone, new.owner_id, null, new.id,
      format('"%s" waa laguu xajiyey ilaa %s. Tixraac %s, rasiid %s.', new.name, sms_date(new.expires_at), new.id, new.receipt),
      format('"%s" is reserved until %s. Ref %s, receipt %s.', new.name, sms_date(new.expires_at), new.id, new.receipt));
  elsif tg_op = 'UPDATE' and new.extended_at is distinct from old.extended_at and new.extended_at is not null then
    perform sms_queue('name.extended', new.phone, new.owner_id, null, new.id,
      format('Xajiska "%s" waa la kordhiyey ilaa %s.', new.name, sms_date(new.expires_at)),
      format('The reservation of "%s" was extended to %s.', new.name, sms_date(new.expires_at)));
  end if;
  return new;
end $$;
drop trigger if exists names_sms on public.name_reservations;
create trigger names_sms after insert or update on public.name_reservations for each row execute function sms_on_name();

-- Renewal reminders sent from Management
create or replace function public.sms_on_reminder() returns trigger
language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  select * into b from businesses where id = new.business_id;
  if b.expires_at is null then return new; end if;
  if b.expires_at < now() then
    perform sms_queue('licence.reminder', b.phone, b.owner_id, b.id, null,
      format('Liisanka %s ee "%s" wuxuu dhacay %s. Fadlan cusboonaysii oo ku bixi Zaad ama eDahab, tixraac %s.', b.licence_no, b.name, sms_date(b.expires_at), b.id),
      format('Licence %s for "%s" expired on %s. Please renew and pay with Zaad or eDahab using ref %s.', b.licence_no, b.name, sms_date(b.expires_at), b.id));
  else
    perform sms_queue('licence.reminder', b.phone, b.owner_id, b.id, null,
      format('Liisanka %s ee "%s" wuxuu dhacayaa %s. Ku cusboonaysii Zaad ama eDahab, tixraac %s.', b.licence_no, b.name, sms_date(b.expires_at), b.id),
      format('Licence %s for "%s" expires on %s. Renew with Zaad or eDahab using ref %s.', b.licence_no, b.name, sms_date(b.expires_at), b.id));
  end if;
  return new;
end $$;
drop trigger if exists reminders_sms on public.reminders;
create trigger reminders_sms after insert on public.reminders for each row execute function sms_on_reminder();

-- Change requests (address, transfer)
create or replace function public.sms_on_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare b businesses;
begin
  if new.status is not distinct from old.status or new.status = 'pending' then return new; end if;
  select * into b from businesses where id = new.business_id;
  if b.id is null then return new; end if;
  perform sms_queue('change.' || new.status, b.phone, b.owner_id, b.id, null,
    format('%s (%s): codsigaaga beddelka %s waa la %s.', new.id, b.name,
      case new.kind when 'address' then 'cinwaanka' else 'lahaanshaha' end,
      case new.status when 'approved' then 'ansixiyey' else 'diiday' end),
    format('%s (%s): your %s change request was %s.', new.id, b.name,
      case new.kind when 'address' then 'address' else 'ownership' end, new.status));
  return new;
end $$;
drop trigger if exists changes_sms on public.change_requests;
create trigger changes_sms after update on public.change_requests for each row execute function sms_on_change();

-- Sign-in codes: the code itself is never stored in the log.
create or replace function public.sms_on_otp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform sms_queue('signin.code', new.phone_key, null, null, null,
    'Koodhkaaga gelitaanka waa ******. Wuxuu shaqaynayaa 5 daqiiqo. Cidna ha la wadaagin.',
    'Your sign-in code is ******. It works for 5 minutes. Never share it.');
  return new;
end $$;
drop trigger if exists otps_sms on public.owner_otps;
create trigger otps_sms after insert on public.owner_otps for each row execute function sms_on_otp();

-- Staff view, with the gateway mode and counts.
create or replace function public.sms_log(p_limit int default 200) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'mode', (select sms_mode from settings where id = 1),
    'today', (select count(*) from sms_outbox where created_at > date_trunc('day', now())),
    'month', (select count(*) from sms_outbox where created_at > date_trunc('month', now())),
    'failed', (select count(*) from sms_outbox where status = 'failed'),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from
      (select id, created_at, business_id, reservation_id, phone, kind, body_so, body_en, status
       from sms_outbox order by created_at desc limit least(greatest(p_limit, 1), 500)) x), '[]'::jsonb));
end $$;
grant execute on function public.sms_log(int) to authenticated;

create or replace function public.set_sms_mode(p_mode text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not has_role('muni_director','admin') then raise exception 'Only the director or the system admin can change the SMS gateway'; end if;
  perform require_strong_auth();
  if p_mode not in ('demo','live') then raise exception 'Unknown mode'; end if;
  update settings set sms_mode = p_mode where id = 1;
  perform audit_write('settings.sms_mode', 'settings', '1', jsonb_build_object('mode', p_mode));
  return p_mode;
end $$;
grant execute on function public.set_sms_mode(text) to authenticated;

-- Demo history: rebuild a believable message log from the seeded records on every reset.
create or replace function public.sms_seed_history() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from sms_outbox where business_id is null and reservation_id is null;
  insert into sms_outbox (created_at, kind, phone, owner_id, business_id, body_so, body_en, status)
  select b.created_at + interval '1 minute', 'application.received', b.phone, b.owner_id, b.id,
    format('%s: codsigaaga "%s" waa la helay. Qiimeeye ayaa kula soo xidhiidhi doona 2 maalmood oo shaqo gudahood.', b.id, b.name),
    format('%s: your application for "%s" was received. An evaluator will contact you within 2 working days.', b.id, b.name), 'demo'
  from businesses b where b.created_at > now() - interval '120 days'
  union all
  select b.evaluated_at + interval '2 minutes', 'application.graded', b.phone, b.owner_id, b.id,
    format('%s: "%s" waxa la siiyey heerka %s. Khidmadda sannadka: $%s. Ku bixi Zaad ama eDahab, tixraac %s.', b.id, b.name, b.grade, (s.fees -> b.sector ->> b.grade), b.id),
    format('%s: "%s" has been graded %s. Annual licence fee: $%s. Pay with Zaad or eDahab using ref %s.', b.id, b.name, b.grade, (s.fees -> b.sector ->> b.grade), b.id), 'demo'
  from businesses b, settings s where s.id = 1 and b.grade is not null and b.evaluated_at > now() - interval '120 days'
  union all
  select p.paid_at + interval '1 minute', 'licence.issued', b.phone, b.owner_id, b.id,
    format('Lacagta waa la helay. Liisanka %s ee "%s" wuxuu shaqaynayaa ilaa %s.', b.licence_no, b.name, sms_date(b.expires_at)),
    format('Payment received. Licence %s for "%s" is valid until %s.', b.licence_no, b.name, sms_date(b.expires_at)), 'demo'
  from businesses b join payments p on p.business_id = b.id where b.licence_no is not null and p.paid_at > now() - interval '120 days'
  union all
  select b.returned_at, 'application.returned', b.phone, b.owner_id, b.id,
    format('%s: fadlan sax codsigaaga oo mar kale soo dir. Sababta: %s', b.id, b.return_reason),
    format('%s: please correct your application and send it again. Reason: %s', b.id, b.return_reason), 'demo'
  from businesses b where b.status = 'returned';
end $$;
revoke all on function public.sms_seed_history() from public, anon, authenticated;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.reset_demo()'::regprocedure);
  if position('sms_seed_history' in d) = 0 then
    d := replace(d, 'perform set_config(''sebr.resetting'', ''off'', true);',
      'perform sms_seed_history();
  perform set_config(''sebr.resetting'', ''off'', true);');
    execute d;
  end if;
end $$;

select reset_demo() as businesses, (select count(*) from sms_outbox) as messages;
