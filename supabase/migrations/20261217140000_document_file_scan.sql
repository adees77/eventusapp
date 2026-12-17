-- Automatic safety check of verification files before they are stored: the content must really be the
-- declared type (magic bytes: PDF / JPEG / PNG / WebP), and active content that has no place in a passport scan
-- is refused (PDF JavaScript, launch actions, embedded files; script or executable payloads glued to an image).
-- It is a structural filter, not a signature antivirus; the result is kept on the document for the admin.

alter table public.vendor_documents
  add column if not exists scan_result text,
  add column if not exists scanned_at timestamptz;

create or replace function public._file_threat(p_mime text, b bytea) returns text
language plpgsql immutable set search_path = '' as $$
declare
  head bytea := substring(b from 1 for 16);
  marker text;
begin
  -- the declared type must match the bytes
  if p_mime = 'application/pdf' and position('\x255044462d'::bytea in substring(b from 1 for 1024)) = 0 then return 'type'; end if;
  if p_mime = 'image/jpeg' and substring(head from 1 for 3) <> '\xffd8ff'::bytea then return 'type'; end if;
  if p_mime = 'image/png' and substring(head from 1 for 8) <> '\x89504e470d0a1a0a'::bytea then return 'type'; end if;
  if p_mime = 'image/webp' and (substring(head from 1 for 4) <> '\x52494646'::bytea or substring(head from 9 for 4) <> '\x57454250'::bytea) then
    return 'type';
  end if;
  -- executables and archives disguised as documents
  if substring(head from 1 for 2) = '\x4d5a'::bytea or substring(head from 1 for 4) = '\x7f454c46'::bytea then return 'executable'; end if;
  -- active content inside a PDF
  if p_mime = 'application/pdf' then
    foreach marker in array array['/JavaScript', '/JS ', '/JS(', '/JS<', '/Launch', '/EmbeddedFile', '/RichMedia', '/XFA', '/SubmitForm', '/ImportData'] loop
      if position(convert_to(marker, 'UTF8') in b) > 0 then return 'active-content'; end if;
    end loop;
  end if;
  -- script or executable payloads appended to a picture (polyglot files)
  if p_mime like 'image/%' then
    foreach marker in array array['<script', '<?php', '<%@', '#!/bin/'] loop
      if position(convert_to(marker, 'UTF8') in b) > 0 then return 'payload'; end if;
    end loop;
    if position('\x504b0304'::bytea in b) > 0 then return 'archive'; end if;
  end if;
  return null;
end $$;
revoke execute on function public._file_threat(text, bytea) from public, anon, authenticated;

create or replace function public.attach_document_file(p_doc uuid, p_mime text, p_data text)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  d public.vendor_documents;
  bytes bytea;
  threat text;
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
  threat := public._file_threat(p_mime, bytes);
  if threat is not null then
    -- nothing is stored (the exception rolls back); the app removes the empty slot and asks for a clean file
    raise exception 'file threat: %', threat using errcode = '22023', hint = 'threat';
  end if;
  insert into admin_panel.document_files (doc_id, mime, size, data) values (d.id, p_mime, length(bytes), bytes)
  on conflict (doc_id) do update set mime = excluded.mime, size = excluded.size, data = excluded.data, created_at = now();
  update public.vendor_documents set storage_path = 'db:' || d.id, scan_result = 'clean', scanned_at = now() where id = d.id;
  return true;
end $function$;
revoke execute on function public.attach_document_file(uuid, text, text) from public, anon;
grant execute on function public.attach_document_file(uuid, text, text) to authenticated;
