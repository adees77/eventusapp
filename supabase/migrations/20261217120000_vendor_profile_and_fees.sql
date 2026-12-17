-- Note: 20261208120000 was applied together with this one; its confirm_booking_payment used wrong
-- column names and is restored below (category is text now).
-- Vendor profile: own banner, links to other social networks, several directions (categories) and
-- free-text directions the vendor (or the AI assistant from the chat) adds; «special offers» flag that only
-- the admin sets (the future targeting slot in the feed). Platform: fixed fee per category instead of a percent.

alter table public.vendors
  add column if not exists banner text not null default '',
  add column if not exists socials jsonb not null default '{}'::jsonb,
  add column if not exists extra_categories text[] not null default '{}',
  add column if not exists custom_directions text[] not null default '{}',
  add column if not exists promoted boolean not null default false;

alter table public.vendors drop constraint if exists vendors_socials_object;
alter table public.vendors add constraint vendors_socials_object check (jsonb_typeof(socials) = 'object');
alter table public.vendors drop constraint if exists vendors_custom_directions_len;
alter table public.vendors add constraint vendors_custom_directions_len check (cardinality(custom_directions) <= 20);
alter table public.vendors drop constraint if exists vendors_extra_categories_len;
alter table public.vendors add constraint vendors_extra_categories_len check (cardinality(extra_categories) <= 10);

-- new ascii-friendly slugs may still be cyrillic for old rows; both are accepted
-- (the app encodes them in links)

-- «promoted» is the admin's lever (paid placement later), the owner cannot set it
create or replace function public.guard_vendor_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    if new.owner_id is distinct from old.owner_id or new.slug is distinct from old.slug
       or new.rating is distinct from old.rating or new.reviews_count is distinct from old.reviews_count
       or new.verified is distinct from old.verified or new.hidden is distinct from old.hidden
       or new.orders_base is distinct from old.orders_base or new.category is distinct from old.category
       or new.promoted is distinct from old.promoted
       or new.verification_state is distinct from old.verification_state
       or new.verification_requested_at is distinct from old.verification_requested_at
       or new.verification_note is distinct from old.verification_note
       or new.verification_reviewed_at is distinct from old.verification_reviewed_at then
      raise exception 'access denied: vendor column' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

alter table public.platform_settings
  add column if not exists fee_mode text not null default 'fixed',
  add column if not exists category_fees jsonb not null default '{}'::jsonb;
alter table public.platform_settings drop constraint if exists platform_settings_fee_mode;
alter table public.platform_settings add constraint platform_settings_fee_mode check (fee_mode in ('percent', 'fixed'));

create or replace function public.admin_panel_act(p_secret text, p_action text, p jsonb)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  -- category actions carry a text id, the rest a uuid
  v_id uuid := case when p->>'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (p->>'id')::uuid end;
  v_cat_id text := left(btrim(coalesce(p->>'id', '')), 40);
  b public.bookings;
  c public.complaints;
  v public.vendors;
  hide boolean;
begin
  if not public._panel_secret_ok(p_secret) then return false; end if;

  case p_action
  when 'vendor' then
    select * into v from public.vendors where vendors.id = v_id;
    if not found then return false; end if;
    update public.vendors set
      hidden = coalesce((p->>'hidden')::boolean, hidden),
      verified = coalesce((p->>'verified')::boolean, verified),
      promoted = coalesce((p->>'promoted')::boolean, promoted),
      verification_state = case when p ? 'verified' then null else verification_state end,
      verification_reviewed_at = case when p ? 'verified' then now() else verification_reviewed_at end,
      name = coalesce(left(nullif(btrim(p->>'name'), ''), 80), name),
      category = coalesce(nullif(p->>'category', ''), category),
      city = coalesce(nullif(p->>'city', ''), city),
      tagline = case when public.is_ltext(p->'tagline') then p->'tagline' else tagline end
    where vendors.id = v.id;
    if (p->>'verified')::boolean is true and not v.verified then
      perform public._notify(v.owner_id, 'system', 'Проверка пройдена — у профиля появилась отметка «Проверен»',
        'Verification passed: your profile is now marked «Verified»', '/vendor/profile#documents');
    end if;

  when 'post_hidden' then
    update public.posts set hidden = (p->>'hidden')::boolean where posts.id = v_id;

  when 'review_hidden' then
    update public.reviews set hidden = (p->>'hidden')::boolean where reviews.id = v_id;

  when 'review_document' then
    update public.vendor_documents set
      status = (p->>'status')::public.doc_status,
      note = case when p->>'status' = 'rejected' then left(nullif(btrim(p->>'note'), ''), 300) end,
      reviewed_at = now()
    where vendor_documents.id = v_id;

  when 'decide_verification' then
    select * into v from public.vendors where vendors.id = v_id;
    if not found then return false; end if;
    if (p->>'approve')::boolean then
      update public.vendors set verified = true, verification_state = null, verification_note = null, verification_reviewed_at = now(),
        hidden = case when (select hide_unverified from public.platform_settings limit 1) then false else hidden end
      where vendors.id = v.id;
      update public.vendor_documents set status = 'approved', reviewed_at = now() where vendor_id = v.id and status = 'pending';
      perform public._notify(v.owner_id, 'system', 'Проверка пройдена — у профиля появилась отметка «Проверен»',
        'Verification passed: your profile is now marked «Verified»', '/vendor/profile#documents');
    else
      update public.vendors set verification_state = 'rejected', verification_note = left(nullif(btrim(p->>'note'), ''), 300),
        verification_requested_at = coalesce(verification_requested_at, now()), verification_reviewed_at = now()
      where vendors.id = v.id;
      perform public._notify(v.owner_id, 'system',
        'Проверка не пройдена' || coalesce(': ' || left(nullif(btrim(p->>'note'), ''), 300), ''),
        'Verification declined' || coalesce(': ' || left(nullif(btrim(p->>'note'), ''), 300), ''), '/vendor/profile#documents');
    end if;

  when 'resolve_complaint' then
    select * into c from public.complaints where complaints.id = v_id;
    if not found then return false; end if;
    hide := (p->>'hide')::boolean;
    update public.complaints
       set status = case when hide then 'resolved'::public.complaint_status else 'dismissed' end,
           resolution = case when hide then 'hidden'::public.complaint_resolution else 'kept' end,
           resolved_at = now()
     where target_id = c.target_id and status = 'open';
    perform public._set_target_hidden(c.target, c.target_id, hide);

  when 'resolve_dispute' then
    b := public._lock_booking(v_id);
    if b.escrow_state <> 'disputed' then return false; end if;
    update public.bookings set dispute_resolution = (p->>'resolution')::public.dispute_resolution, dispute_resolved_at = now()
     where bookings.id = b.id returning * into b;
    if p->>'resolution' = 'release' then perform public._release(b); else perform public._refund(b); end if;

  when 'settings' then
    update public.platform_settings set
      fee_percent = coalesce(least(30, greatest(0, (p->>'feePercent')::numeric)), fee_percent),
      fee_mode = case when p->>'feeMode' in ('percent', 'fixed') then p->>'feeMode' else fee_mode end,
      category_fees = case when jsonb_typeof(p->'categoryFees') = 'object' then
          coalesce((select jsonb_object_agg(left(k, 40), least(100000000, greatest(0, round(val::numeric))))
                      from jsonb_each_text(p->'categoryFees') as e(k, val) where val ~ '^[0-9]+(\.[0-9]+)?$'), '{}'::jsonb)
        else category_fees end,
      default_prepay_percent = coalesce(least(100, greatest(0, (p->>'defaultPrepayPercent')::int)), default_prepay_percent),
      auto_release_days = coalesce(least(60, greatest(0, (p->>'autoReleaseDays')::int)), auto_release_days),
      auto_hide_complaints = coalesce(least(20, greatest(0, (p->>'autoHideComplaints')::int)), auto_hide_complaints),
      low_rating_threshold = coalesce(least(4, greatest(1, (p->>'lowRatingThreshold')::int)), low_rating_threshold),
      required_docs = case when jsonb_typeof(p->'requiredDocs') = 'array'
                        then array(select distinct x::public.doc_kind from jsonb_array_elements_text(p->'requiredDocs') x) else required_docs end,
      notify_on_complaint = coalesce((p->>'notifyOnComplaint')::boolean, notify_on_complaint),
      hide_unverified = coalesce((p->>'hideUnverified')::boolean, hide_unverified),
      hide_prices = coalesce((p->>'hidePrices')::boolean, hide_prices),
      support_phone = coalesce(left(btrim(p->>'supportPhone'), 40), support_phone),
      support_email = coalesce(left(btrim(p->>'supportEmail'), 80), support_email)
    where true;

  when 'category_add' then
    if v_cat_id !~ '^[a-z0-9-]{2,40}$' or not public.is_ltext(p->'name') then return false; end if;
    if exists (select 1 from public.categories where id = v_cat_id) then return false; end if;
    insert into public.categories (id, name, icon, sort_order)
    values (v_cat_id, p->'name', coalesce(nullif(left(btrim(p->>'icon'), 30), ''), 'tag'),
            coalesce((select max(sort_order) from public.categories), 0) + 1);

  when 'category_remove' then
    if v_cat_id = '' then return false; end if;
    if exists (select 1 from public.vendors where category = v_cat_id) then return false; end if;
    delete from public.categories where id = v_cat_id;
    if not found then return false; end if;

  else
    return false;
  end case;
  return true;
end $function$;

revoke execute on function public.admin_panel_act(text, text, jsonb) from public, authenticated;
grant execute on function public.admin_panel_act(text, text, jsonb) to anon;
revoke execute on function public.guard_vendor_columns() from public, anon, authenticated;

-- older verification notifications pointed at the profile editor root; the documents tab is where they belong
update public.notifications set href = '/vendor/profile#documents'
 where href = '/vendor/profile' and (text->>'ru') like 'Проверка%';

-- 20261208's confirm_booking_payment referenced columns that do not exist; the original logic with a text category
create or replace function public.confirm_booking_payment(p_booking uuid, p_payment_ref text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  conv uuid;
  cat text;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'booking not found' using errcode = 'P0002'; end if;
  if b.status <> 'pending' or b.escrow_state <> 'none' then raise exception 'escrow: state' using errcode = '22023'; end if;
  perform 1 from public.offers where id = b.offer_id for update;
  if (select total_units from public.offers where id = b.offer_id) - public._units_taken(b.offer_id, b.date, b.id) < b.qty then
    raise exception 'not enough units' using errcode = 'P0001', hint = 'availability';
  end if;
  select id into conv from public.conversations where booking_id = b.id;
  if conv is null then
    update public.conversations set booking_id = b.id
     where id = (select id from public.conversations where client_id = b.client_id and vendor_id = b.vendor_id and booking_id is null limit 1)
    returning id into conv;
  end if;
  if conv is null then
    insert into public.conversations (client_id, vendor_id, booking_id) values (b.client_id, b.vendor_id, b.id) returning id into conv;
  end if;
  update public.bookings
     set status = 'prepaid', escrow_state = 'held', escrow_amount = b.prepay_amount, held_at = now(), payment_ref = p_payment_ref
   where id = b.id;
  insert into public.transactions (kind, amount, booking_id, vendor_id, client_id) values ('hold', b.prepay_amount, b.id, b.vendor_id, b.client_id);
  if b.event_id is not null then
    select category into cat from public.vendors where id = b.vendor_id;
    update public.events
       set checklist = (
         select coalesce(jsonb_agg(case when item ->> 'category' = cat then item || '{"done":true}' else item end), '[]')
         from jsonb_array_elements(checklist) item)
     where id = b.event_id;
  end if;
  return conv;
end $$;
revoke execute on function public.confirm_booking_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.confirm_booking_payment(uuid, text) to service_role;
