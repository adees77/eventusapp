-- Admin panel (admin.eventusai.app) reads real sign-ups from here. The panel has its own password
-- and no Supabase session, so its server (app/api/admin/users) calls this function with a server-only
-- secret (env ADMIN_DB_SECRET, 256-bit random). Only its SHA-256 lives in the database, in a schema the
-- Data API does not expose. Without the secret the function returns nothing.

create schema if not exists admin_panel;
revoke all on schema admin_panel from public, anon, authenticated;

create table if not exists admin_panel.secrets (
  name text primary key,
  sha256 text not null,
  updated_at timestamptz not null default now()
);
revoke all on admin_panel.secrets from public, anon, authenticated;

create or replace function public.admin_panel_profiles(p_secret text)
returns setof public.profiles
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_secret is null or length(p_secret) < 32 or not exists (
    select 1 from admin_panel.secrets s
    where s.name = 'panel' and s.sha256 = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    return;
  end if;
  return query select * from public.profiles order by created_at desc;
end;
$$;

revoke execute on function public.admin_panel_profiles(text) from public, anon, authenticated;
-- the panel's server calls it with the publishable key: the secret, not the role, is the guard
grant execute on function public.admin_panel_profiles(text) to anon;
