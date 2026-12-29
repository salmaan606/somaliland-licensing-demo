-- SEBR phase 7: documents. Owners attach their ID card and a photo of the premises to an
-- application; evaluators attach their photos. Files sit in a private storage bucket and
-- only staff and the business's own owner can open them, through short-lived links.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.documents (
  id bigserial primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('id_card','premises','evaluation','other')),
  path text not null unique,
  file_name text,
  size_bytes int,
  mime text,
  uploaded_by uuid default auth.uid(),
  uploaded_role text,
  uploaded_name text,
  created_at timestamptz not null default now()
);
create index if not exists documents_business_idx on public.documents (business_id);
alter table public.documents enable row level security;
drop policy if exists documents_read on public.documents;
create policy documents_read on public.documents for select to authenticated using (
  coalesce(my_role(), 'owner') <> 'owner'
  or exists (select 1 from businesses b where b.id = business_id and is_mine(b.owner_id, b.phone)));

-- Files: each person uploads only into their own folder; staff and the business owner can read.
drop policy if exists docs_upload on storage.objects;
create policy docs_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists docs_read on storage.objects;
create policy docs_read on storage.objects for select to authenticated using (
  bucket_id = 'documents' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or coalesce(public.my_role(), 'owner') <> 'owner'
    or exists (select 1 from public.documents d join public.businesses b on b.id = d.business_id
               where d.path = name and public.is_mine(b.owner_id, b.phone))));

-- Records an uploaded file against an application, after checking who may add what.
create or replace function public.attach_document(p_business text, p_kind text, p_path text, p_name text default null,
  p_size int default null, p_mime text default null) returns documents
language plpgsql security definer set search_path = public, storage as $$
declare b businesses; d documents; r text := my_role(); n int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from businesses where id = p_business;
  if b.id is null then raise exception 'Application not found'; end if;
  if p_kind not in ('id_card','premises','evaluation','other') then raise exception 'Unknown document type'; end if;
  if p_path not like auth.uid()::text || '/' || p_business || '/%' then raise exception 'Not allowed'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = p_path) then
    raise exception 'The file did not upload. Try again'; end if;
  if p_kind = 'evaluation' then
    if r not in ('evaluator','field_supervisor') then raise exception 'Only evaluators add evaluation photos'; end if;
  elsif not (is_mine(b.owner_id, b.phone) or r in ('muni_clerk','muni_officer','muni_director')) then
    raise exception 'Only the owner or the municipal desk can add documents';
  end if;
  select count(*) into n from documents where business_id = p_business and kind = p_kind;
  if n >= 10 then raise exception 'Too many files of this type for one application'; end if;
  insert into documents (business_id, kind, path, file_name, size_bytes, mime, uploaded_role, uploaded_name)
  values (p_business, p_kind, p_path, left(p_name, 120), p_size, left(p_mime, 60), r,
    (select full_name from profiles where id = auth.uid()))
  returning * into d;
  perform audit_write('document.added', 'business', p_business,
    jsonb_build_object('kind', p_kind, 'file', d.file_name, 'size', p_size));
  return d;
end $$;
grant execute on function public.attach_document(text,text,text,text,int,text) to authenticated;
revoke all on function public.attach_document(text,text,text,text,int,text) from anon;
grant select on public.documents to authenticated;

select 'ok' as documents;
