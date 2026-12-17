-- Business model: a fixed commission per deal, set by the admin for each category (platform_settings.category_fees,
-- som). fee_mode 'percent' keeps the old fee_percent. The fee never exceeds what is held.
create or replace function public._platform_fee(p_vendor uuid, p_amount int) returns int
language sql stable security definer set search_path = '' as $$
  select least(greatest(p_amount, 0), greatest(0,
    case when s.fee_mode = 'fixed'
      then coalesce((s.category_fees ->> (select category from public.vendors where id = p_vendor))::numeric, 0)
      else p_amount * s.fee_percent / 100.0 end))::int
  from public.platform_settings s limit 1
$$;
revoke execute on function public._platform_fee(uuid, int) from public, anon, authenticated;

create or replace function public._release(b public.bookings) returns void
language plpgsql security definer set search_path = '' as $$
declare fee int := coalesce(public._platform_fee(b.vendor_id, b.escrow_amount), 0);
begin
  update public.bookings set escrow_state = 'released', released_at = now(), status = 'confirmed' where id = b.id;
  insert into public.transactions (kind, amount, booking_id, vendor_id, client_id) values
    ('release', b.escrow_amount - fee, b.id, b.vendor_id, b.client_id),
    ('fee', fee, b.id, b.vendor_id, null);
end $$;
revoke execute on function public._release(public.bookings) from public, anon, authenticated;
