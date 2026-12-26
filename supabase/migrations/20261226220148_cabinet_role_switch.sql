-- The same account can use both cabinets once it has a vendor profile.
create function public.set_cabinet_role(p_role public.user_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._uid();
begin
  if p_role is null or p_role not in ('client', 'vendor')
    or not exists (select 1 from public.vendors where owner_id = me) then
    perform public._deny('setCabinetRole');
  end if;

  update public.profiles
    set role = p_role
    where id = me and role in ('client', 'vendor') and not needs_onboarding and not blocked;
  if not found then perform public._deny('setCabinetRole'); end if;
end $$;

revoke execute on function public.set_cabinet_role(public.user_role) from public, anon, authenticated;
grant execute on function public.set_cabinet_role(public.user_role) to authenticated;

-- A vendor using the client cabinet can book and contact other businesses.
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
  if v.hidden then raise exception 'offer not found' using errcode = 'P0002'; end if;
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

create or replace function public.ensure_conversation(p_vendor uuid, p_booking uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._uid();
  client uuid;
  conv uuid;
begin
  if p_booking is not null then
    select client_id into client from public.bookings
     where id = p_booking and vendor_id = p_vendor and (client_id = me or public.owns_vendor(vendor_id) or public.is_admin());
    if client is null then perform public._deny('ensureConversation'); end if;
    select id into conv from public.conversations where booking_id = p_booking;
    if conv is not null then return conv; end if;
    -- the general thread becomes the booking's thread
    update public.conversations set booking_id = p_booking
     where id = (select id from public.conversations where client_id = client and vendor_id = p_vendor and booking_id is null limit 1)
    returning id into conv;
    if conv is null then
      insert into public.conversations (client_id, vendor_id, booking_id) values (client, p_vendor, p_booking) returning id into conv;
    end if;
    return conv;
  end if;

  if not exists (select 1 from public.profiles where id = me and role = 'client') then perform public._deny('ensureConversation'); end if;
  if public.owns_vendor(p_vendor) then perform public._deny('ensureConversation:ownVendor'); end if;
  if not public.vendor_visible(p_vendor) then raise exception 'vendor not found' using errcode = 'P0002'; end if;
  select id into conv from public.conversations where client_id = me and vendor_id = p_vendor order by booking_id nulls first, updated_at desc limit 1;
  if conv is null then
    insert into public.conversations (client_id, vendor_id) values (me, p_vendor)
    on conflict (client_id, vendor_id) where booking_id is null do update set updated_at = excluded.updated_at
    returning id into conv;
  end if;
  return conv;
end $$;
