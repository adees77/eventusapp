-- Vendors can edit their profiles, while the platform sets the percentage for new bookings.
create or replace function public.guard_vendor_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    if new.owner_id is distinct from old.owner_id or new.slug is distinct from old.slug
       or new.rating is distinct from old.rating or new.reviews_count is distinct from old.reviews_count
       or new.verified is distinct from old.verified or new.hidden is distinct from old.hidden
       or new.orders_base is distinct from old.orders_base or new.category is distinct from old.category
       or new.promoted is distinct from old.promoted
       or new.prepay_percent is distinct from old.prepay_percent
       or new.verification_state is distinct from old.verification_state
       or new.verification_requested_at is distinct from old.verification_requested_at
       or new.verification_note is distinct from old.verification_note
       or new.verification_reviewed_at is distinct from old.verification_reviewed_at then
      raise exception 'access denied: vendor column' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create function public.apply_platform_prepayment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.vendors
     set prepay_percent = new.default_prepay_percent
   where prepay_percent is distinct from new.default_prepay_percent;
  return new;
end $$;

revoke execute on function public.apply_platform_prepayment() from public, anon, authenticated;

create trigger apply_platform_prepayment
after update of default_prepay_percent on public.platform_settings
for each row when (old.default_prepay_percent is distinct from new.default_prepay_percent)
execute function public.apply_platform_prepayment();

-- Existing bookings keep their stored prepayment amount.
update public.vendors as v
   set prepay_percent = s.default_prepay_percent
  from public.platform_settings as s
 where v.prepay_percent is distinct from s.default_prepay_percent;
