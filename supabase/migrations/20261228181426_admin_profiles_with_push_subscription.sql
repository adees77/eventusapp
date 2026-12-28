-- The panel needs a subscription status, without the device endpoints or keys.
create function public.admin_panel_profiles_with_push(p_secret text)
returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object(
    'push_subscribed', case when p.role in ('client', 'vendor') then exists (
      select 1 from admin_panel.push_subscriptions s where s.user_id = p.id
    ) end
  )
  from public.admin_panel_profiles(p_secret) p
  order by p.created_at desc
$$;

revoke execute on function public.admin_panel_profiles_with_push(text) from public, anon, authenticated;
grant execute on function public.admin_panel_profiles_with_push(text) to anon;
