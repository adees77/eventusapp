-- Verification papers: the file itself, not only its name. Files live in the admin_panel schema
-- (not exposed by the Data API): the vendor attaches one to their own pending document through a
-- function, the admin panel's server reads it with the server-only secret. Passports never sit in a
-- public bucket and need no service-role key. Limits: PDF/JPEG/PNG/WebP, up to 5 MB.

create table if not exists admin_panel.document_files (
  doc_id uuid primary key references public.vendor_documents (id) on delete cascade,
  mime text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size int not null check (size between 1 and 5242880),
  data bytea not null,
  created_at timestamptz not null default now()
);
revoke all on admin_panel.document_files from public, anon, authenticated;

create or replace function public.attach_document_file(p_doc uuid, p_mime text, p_data text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  d public.vendor_documents;
  bytes bytea;
begin
  select * into d from public.vendor_documents where id = p_doc;
  if not found or not public.owns_vendor(d.vendor_id) or d.status <> 'pending' or not public.is_active_user() then
    perform public._deny('attachDocumentFile');
  end if;
  if p_mime not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then
    raise exception 'file type' using errcode = '22023';
  end if;
  if p_data is null or length(p_data) > 7100000 then raise exception 'file size' using errcode = '22023'; end if;
  bytes := decode(p_data, 'base64');
  if length(bytes) = 0 or length(bytes) > 5242880 then raise exception 'file size' using errcode = '22023'; end if;
  insert into admin_panel.document_files (doc_id, mime, size, data) values (d.id, p_mime, length(bytes), bytes)
  on conflict (doc_id) do update set mime = excluded.mime, size = excluded.size, data = excluded.data, created_at = now();
  update public.vendor_documents set storage_path = 'db:' || d.id where id = d.id;
  return true;
end $$;

create or replace function public.admin_panel_document_file(p_secret text, p_doc uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._panel_secret_ok(p_secret) then return null; end if;
  return (
    select jsonb_build_object('mime', f.mime, 'name', d.file_name, 'data', encode(f.data, 'base64'))
    from admin_panel.document_files f join public.vendor_documents d on d.id = f.doc_id
    where f.doc_id = p_doc
  );
end $$;

revoke execute on function public.attach_document_file(uuid, text, text) from public, anon, authenticated;
grant execute on function public.attach_document_file(uuid, text, text) to authenticated;
revoke execute on function public.admin_panel_document_file(text, uuid) from public, anon, authenticated;
-- the panel's server calls it with the publishable key: the secret, not the role, is the guard
grant execute on function public.admin_panel_document_file(text, uuid) to anon;
