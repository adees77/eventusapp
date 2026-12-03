-- Blocking from the admin panel (admin.eventusai.app) works for real: the panel's server
-- (app/api/admin/users/block) calls this function with the same server-only secret as
-- admin_panel_profiles. It sets profiles.blocked (RLS already denies a blocked user any writes),
-- bans the Supabase Auth user (no new sign-in by code or Google) and ends every session, so the
-- refresh token dies at once. Unblocking lifts the ban. The app also signs a blocked profile out.

create or replace function public.admin_panel_set_blocked(p_secret text, p_user uuid, p_blocked boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_secret is null or length(p_secret) < 32 or p_user is null or p_blocked is null or not exists (
    select 1 from admin_panel.secrets s
    where s.name = 'panel' and s.sha256 = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    return false;
  end if;

  update public.profiles set blocked = p_blocked where id = p_user;
  if not found then
    return false;
  end if;

  update auth.users set banned_until = case when p_blocked then 'infinity'::timestamptz else null end where id = p_user;
  if p_blocked then
    delete from auth.sessions where user_id = p_user; -- refresh tokens go with their sessions
  end if;
  return true;
end;
$$;

revoke execute on function public.admin_panel_set_blocked(text, uuid, boolean) from public, anon, authenticated;
-- the panel's server calls it with the publishable key: the secret, not the role, is the guard
grant execute on function public.admin_panel_set_blocked(text, uuid, boolean) to anon;
