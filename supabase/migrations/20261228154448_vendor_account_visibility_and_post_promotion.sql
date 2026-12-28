-- Account blocks hide the owner's catalog without overwriting moderation decisions.
create or replace function public.vendor_visible(p_vendor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.vendors v
    join public.profiles owner on owner.id = v.owner_id
    where v.id = p_vendor
      and ((select public.is_admin()) or (
        not owner.blocked and (not v.hidden or v.owner_id = (select auth.uid()))
      ))
  )
$$;

alter policy vendors_select on public.vendors
  using (public.vendor_visible(id));

alter policy posts_select on public.posts
  using (public.vendor_visible(vendor_id) and (
    not hidden or public.owns_vendor(vendor_id) or (select public.is_admin())
  ));

alter policy reviews_select on public.reviews
  using (public.vendor_visible(vendor_id) and (
    not hidden or author_id = (select auth.uid()) or public.owns_vendor(vendor_id) or (select public.is_admin())
  ));

alter policy likes_select on public.post_likes
  using (exists (select 1 from public.posts where id = post_id));

create or replace function public.profile_cards(p_ids uuid[]) returns table (id uuid, name text, avatar text, role public.user_role)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.avatar, p.role
  from public.profiles p
  where p.id = any (p_ids) and (not p.blocked or (select public.is_admin()))
  limit 200
$$;

-- The booking RPC bypasses RLS, so it must check visibility for a known offer ID.
create or replace function public.create_booking(p_offer uuid, p_date date, p_qty int, p_event uuid default null, p_note text default null)
returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._uid();
  o public.offers;
  v public.vendors;
  qty int := greatest(1, coalesce(p_qty, 1));
  free int;
  b public.bookings;
begin
  if not exists (select 1 from public.profiles where id = me and role = 'client') then perform public._deny('createBooking'); end if;
  -- the row lock serialises bookings of this offer: two clients cannot take the last unit at once
  select * into o from public.offers where id = p_offer for update;
  if not found or not o.active then raise exception 'offer not found' using errcode = 'P0002'; end if;
  select * into v from public.vendors where id = o.vendor_id;
  if v.owner_id = me then perform public._deny('createBooking:ownVendor'); end if;
  if not public.vendor_visible(v.id) then raise exception 'offer not found' using errcode = 'P0002'; end if;
  if p_date < current_date then raise exception 'date in the past' using errcode = '22023'; end if;
  if o.max_per_booking is not null and qty > o.max_per_booking then raise exception 'too many units' using errcode = '22023'; end if;
  if p_event is not null and not exists (select 1 from public.events where id = p_event and client_id = me) then
    perform public._deny('createBooking:event');
  end if;

  free := o.total_units - public._units_taken(o.id, p_date);
  if free < qty then
    raise exception 'not enough units' using errcode = 'P0001', detail = json_build_object('free', greatest(free, 0))::text, hint = 'availability';
  end if;

  insert into public.bookings (offer_id, vendor_id, client_id, event_id, date, qty, total, prepay_amount, note, escrow_amount)
  values (o.id, v.id, me, p_event, p_date, qty, o.price * qty, round(o.price * qty * v.prepay_percent / 100.0)::int,
          nullif(left(btrim(coalesce(p_note, '')), 500), ''), 0)
  returning * into b;
  return b;
end $$;

-- Special offers are selected per post. Legacy vendor flags do not nominate any posts.
alter table public.posts add column promoted boolean not null default false;

create or replace function public.guard_post_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    if (tg_op = 'UPDATE' and (
      new.hidden is distinct from old.hidden
      or new.promoted is distinct from old.promoted
      or new.base_likes is distinct from old.base_likes
      or new.vendor_id is distinct from old.vendor_id
    )) or (tg_op = 'INSERT' and (new.hidden or new.promoted or new.base_likes <> 0)) then
      raise exception 'access denied: post column' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create function public.admin_panel_set_post_promoted(p_secret text, p_post uuid, p_promoted boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public._panel_secret_ok(p_secret) or p_post is null or p_promoted is null then
    return false;
  end if;

  update public.posts set promoted = p_promoted where id = p_post;
  return found;
end $$;

revoke execute on function public.admin_panel_set_post_promoted(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_panel_set_post_promoted(text, uuid, boolean) to anon;
