-- Count requests the client submitted, plus directly paid bookings.
create or replace function public.admin_support_broadcast_audience(
  p_secret text, p_role text, p_activity text, p_days integer, p_max_posts integer, p_max_requests integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := now() - make_interval(days => p_days);
begin
  if not coalesce(public.admin_panel_secret_ok(p_secret), false)
    or p_role not in ('all','client','vendor') or p_activity not in ('all','active','inactive') or p_days not in (7,30,90) then return null; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(a) order by a.name, a.id)
    from (
      select p.id,
        coalesce(nullif(v.name,''),nullif(p.name,''),p.email,'—') as name,
        p.email, case when v.id is not null or p.role='vendor' then 'vendor' else 'client' end as role,
        p.last_active_at as "lastActiveAt", posts.n as posts, requests.n as requests
      from public.profiles p
      left join public.vendors v on v.owner_id=p.id
      left join lateral (
        select count(*)::int as n from public.posts where vendor_id=v.id and not hidden and created_at >= since
      ) posts on v.id is not null
      left join lateral (
        select count(*)::int as n from public.bookings
        where vendor_id=v.id and (
          requested_at >= since
          or (requested_at is null and status in ('prepaid','confirmed','completed') and created_at >= since)
        )
      ) requests on v.id is not null
      where p.role in ('client','vendor') and not p.blocked
        and (p_role='all' or (p_role='vendor')=(v.id is not null or p.role='vendor'))
        and (p_activity='all'
          or (p_activity='active' and p.last_active_at >= since)
          or (p_activity='inactive' and (p.last_active_at is null or p.last_active_at < since)))
        and (p_role<>'vendor' or p_max_posts is null or coalesce(posts.n,0) <= p_max_posts)
        and (p_role<>'vendor' or p_max_requests is null or coalesce(requests.n,0) <= p_max_requests)
    ) a
  ),'[]'::jsonb);
end $$;
