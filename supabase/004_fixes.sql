-- Supabase blocks UPDATE/DELETE without a WHERE clause when called through the API. Add explicit ones.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.reset_demo()'::regprocedure);
  d := replace(d, 'delete from businesses;', 'delete from businesses where true;');
  d := replace(d, 'split = 60;', 'split = 60 where id = 1;');
  execute d;
  d := pg_get_functiondef('public.update_settings(jsonb,integer)'::regprocedure);
  d := replace(d, 'split = coalesce(p_split, split) returning', 'split = coalesce(p_split, split) where id = 1 returning');
  execute d;
end $$;
