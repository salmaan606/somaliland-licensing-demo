-- Registration app: one call that returns what the public/owner side may see.
-- Public fields for every business; owner details and payments only for the caller's own businesses.
create or replace function public.registration_snapshot() returns jsonb
language sql stable security definer set search_path = public as $$
  with m as (
    select generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') as m
  )
  select jsonb_build_object(
    'fees', (select fees from settings), 'split', (select split from settings),
    'biz', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.id, 'name', b.name, 'sector', b.sector, 'district', b.district, 'status', b.status,
        'createdAt', b.created_at, 'evaluatedAt', b.evaluated_at, 'grade', b.grade, 'overrideStatus', b.override_status,
        'licenceNo', b.licence_no, 'issuedAt', b.issued_at, 'expiresAt', b.expires_at, 'evaluator', b.evaluator,
        'mine', b.owner_id = auth.uid(),
        'owner', case when b.owner_id = auth.uid() then b.owner_name end,
        'phone', case when b.owner_id = auth.uid() then b.phone end,
        'address', case when b.owner_id = auth.uid() or b.licence_no is not null then b.address end,
        'payments', case when b.owner_id = auth.uid() then coalesce((select jsonb_agg(jsonb_build_object(
            'receipt', p.receipt, 'amount', p.amount, 'at', p.paid_at, 'method', p.method, 'split', p.split) order by p.paid_at)
          from payments p where p.business_id = b.id), '[]'::jsonb) else '[]'::jsonb end
      ) order by b.created_at desc) from businesses b), '[]'::jsonb),
    'stats', jsonb_build_object(
      'monthly', (select jsonb_agg(coalesce((select sum(amount) from payments where date_trunc('month', paid_at) = m.m), 0) order by m.m) from m),
      'collected12', (select coalesce(sum(amount), 0) from payments where paid_at > now() - interval '365 days'))
  ) $$;
grant execute on function public.registration_snapshot() to anon, authenticated;

-- Owner name and address are printed on the licence itself, so the licence page may show them.
create or replace function public.licence_card(q text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'owner', owner_name, 'address', address)
  from businesses where licence_no is not null and (upper(id) = upper(trim(q)) or upper(licence_no) = upper(trim(q))) limit 1 $$;
grant execute on function public.licence_card(text) to anon, authenticated;
