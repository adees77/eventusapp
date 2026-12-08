-- Dynamic categories (text instead of fixed enum) + user last_active_at tracking for the admin panel.

-- 1. Convert category_id columns to text so admins can add/remove categories at runtime
alter table public.vendors drop constraint if exists vendors_category_fkey;
alter table public.categories alter column id type text using id::text;
alter table public.vendors alter column category type text using category::text;
alter table public.posts alter column category type text using category::text;
alter table public.vendors add constraint vendors_category_fkey foreign key (category) references public.categories (id);

-- 2. Track user's last activity timestamp
alter table public.profiles add column if not exists last_active_at timestamptz;

create or replace function public.touch_last_active() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return; end if;
  update public.profiles set last_active_at = now() where id = me;
end $$;

revoke execute on function public.touch_last_active() from public, anon;
grant execute on function public.touch_last_active() to authenticated;

-- 3. Update sign_up_vendor and confirm_booking_payment to use text instead of category_id enum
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
     where client_id = b.client_id and vendor_id = b.vendor_id and booking_id is null
     returning id into conv;
  end if;
  if conv is null then
    insert into public.conversations (client_id, vendor_id, booking_id) values (b.client_id, b.vendor_id, b.id) returning id into conv;
  end if;

  update public.bookings
     set status = 'prepaid',
         escrow_state = 'held',
         escrow_held_at = now(),
         escrow_payment_ref = left(btrim(p_payment_ref), 120)
   where id = b.id
   returning * into b;

  insert into public.transactions (kind, booking_id, vendor_id, client_id, amount, note)
  values ('hold', b.id, b.vendor_id, b.client_id, b.prepay, 'Предоплата заморожена на эскроу');

  select category into cat from public.vendors where id = b.vendor_id;
  if b.event_id is not null and cat is not null then
    update public.events
       set checklist = (
         select coalesce(jsonb_agg(
           case when elem ->> 'category' = cat then jsonb_set(elem, '{done}', 'true'::jsonb) else elem end
         ), '[]'::jsonb)
         from jsonb_array_elements(checklist) elem
       )
     where id = b.event_id and client_id = b.client_id;
  end if;

  return conv;
end $$;

create or replace function public.sign_up_vendor(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._uid();
  s public.platform_settings := (select x from public.platform_settings x);
  v public.vendors;
  v_name text := left(btrim(coalesce(p ->> 'name', '')), 80);
  v_tagline text := left(btrim(coalesce(p ->> 'tagline', '')), 160);
  v_photos text[] := coalesce((select array_agg(x) from (select jsonb_array_elements_text(p -> 'photos') x limit 10) t), '{}');
  v_portfolio text[];
  v_offer uuid;
  v_post uuid;
begin
  v_portfolio := coalesce((select array_agg(x) from (select jsonb_array_elements_text(p -> 'portfolio') x limit 20) t), v_photos);
  if (select role from public.profiles where id = me) = 'admin' then perform public._deny('signUpVendor'); end if;
  if v_name = '' or p ->> 'category' is null or not public.is_ltext(p -> 'offer' -> 'unit') then
    raise exception 'invalid sign-up' using errcode = '22023';
  end if;

  update public.profiles
     set name = coalesce(nullif(left(btrim(p ->> 'ownerName'), 80), ''), profiles.name), role = 'vendor',
         needs_onboarding = false, onboarded_at = now(), phone = coalesce(nullif(left(btrim(p ->> 'phone'), 30), ''), profiles.phone)
   where id = me;

  insert into public.vendors as t (owner_id, slug, name, category, city, tagline, phone, specs, portfolio, cover, hidden, prepay_percent)
  values (
    me,
    coalesce(nullif(trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9а-яё]+', '-', 'g')), ''), 'vendor') || '-' || substr(md5(gen_random_uuid()::text), 1, 4),
    v_name, btrim(p ->> 'category'), coalesce(p ->> 'city', 'bishkek'),
    jsonb_build_object('ru', v_tagline, 'en', v_tagline),
    coalesce(left(btrim(p ->> 'phone'), 30), ''),
    coalesce(p -> 'specs', '{}'), v_portfolio, coalesce(p ->> 'cover', v_photos[1], ''),
    s.hide_unverified, s.default_prepay_percent
  )
  on conflict (owner_id) do update set
    name = excluded.name, category = excluded.category, city = excluded.city, tagline = excluded.tagline,
    phone = excluded.phone, specs = excluded.specs,
    portfolio = case when cardinality(excluded.portfolio) > 0 then excluded.portfolio else t.portfolio end,
    cover = coalesce(nullif(excluded.cover, ''), t.cover)
  returning * into v;

  select id into v_offer from public.offers where vendor_id = v.id order by created_at limit 1;
  if v_offer is null then
    insert into public.offers (vendor_id, title, description, price, unit, photos)
    values (v.id,
            jsonb_build_object('ru', left(btrim(p -> 'offer' ->> 'title'), 120), 'en', left(btrim(p -> 'offer' ->> 'title'), 120)),
            '{"ru":"","en":""}', greatest(0, coalesce((p -> 'offer' ->> 'price')::int, 0)), p -> 'offer' -> 'unit', v_photos[1:1])
    returning id into v_offer;
  end if;

  select id into v_post from public.posts where vendor_id = v.id order by created_at limit 1;
  if v_post is null and cardinality(coalesce(nullif(v_photos, '{}'), v.portfolio[1:3])) > 0 then
    insert into public.posts (vendor_id, photos, caption, category, offer_id, ratio)
    values (v.id, coalesce(nullif(v_photos, '{}'), v.portfolio[1:3]),
            jsonb_build_object('ru', v_tagline, 'en', v_tagline), v.category, v_offer, 1.25)
    returning id into v_post;
  end if;

  return jsonb_build_object('vendorId', v.id, 'slug', v.slug, 'offerId', v_offer, 'postId', v_post);
end $$;

-- 4. Include categories in admin_panel_snapshot and allow category_add / category_remove in admin_panel_act
create or replace function public.admin_panel_snapshot(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._panel_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'icon', c.icon, 'order', c.sort_order) order by c.sort_order) from public.categories c), '[]'),
    'vendors', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc) from public.vendors v), '[]'),
    'offers', coalesce((select jsonb_agg(to_jsonb(o)) from public.offers o), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from (select * from public.posts order by created_at desc limit 2000) p), '[]'),
    'reviews', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (select * from public.reviews order by created_at desc limit 2000) r), '[]'),
    'bookings', coalesce((select jsonb_agg(to_jsonb(b) order by b.created_at desc) from (select * from public.bookings order by created_at desc limit 2000) b), '[]'),
    'transactions', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select * from public.transactions order by created_at desc limit 5000) t), '[]'),
    'documents', coalesce((select jsonb_agg(to_jsonb(d) order by d.uploaded_at desc) from public.vendor_documents d), '[]'),
    'complaints', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc) from (select * from public.complaints order by created_at desc limit 2000) c), '[]'),
    'conversations', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'client_id', c.client_id, 'vendor_id', c.vendor_id, 'booking_id', c.booking_id,
                                 'created_at', c.created_at, 'updated_at', c.updated_at)) from public.conversations c where c.booking_id is not null), '[]'),
    'settings', (select to_jsonb(s) from public.platform_settings s limit 1)
  );
end $$;

create or replace function public.admin_panel_act(p_secret text, p_action text, p jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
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
      verification_state = case when p ? 'verified' then null else verification_state end,
      verification_reviewed_at = case when p ? 'verified' then now() else verification_reviewed_at end,
      name = coalesce(left(nullif(btrim(p->>'name'), ''), 80), name),
      category = coalesce(nullif(btrim(p->>'category'), ''), category),
      city = coalesce(nullif(p->>'city', ''), city),
      tagline = case when public.is_ltext(p->'tagline') then p->'tagline' else tagline end
    where vendors.id = v.id;
    if (p->>'verified')::boolean is true and not v.verified then
      perform public._notify(v.owner_id, 'system', 'Проверка пройдена — у профиля появилась отметка «Проверен»',
        'Verification passed: your profile is now marked «Verified»', '/vendor/profile');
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
        'Verification passed: your profile is now marked «Verified»', '/vendor/profile');
    else
      update public.vendors set verification_state = 'rejected', verification_note = left(nullif(btrim(p->>'note'), ''), 300),
        verification_requested_at = coalesce(verification_requested_at, now()), verification_reviewed_at = now()
      where vendors.id = v.id;
      perform public._notify(v.owner_id, 'system',
        'Проверка не пройдена' || coalesce(': ' || left(nullif(btrim(p->>'note'), ''), 300), ''),
        'Verification declined' || coalesce(': ' || left(nullif(btrim(p->>'note'), ''), 300), ''), '/vendor/profile');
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
    values (
      v_cat_id,
      p->'name',
      coalesce(nullif(left(btrim(p->>'icon'), 30), ''), 'tag'),
      coalesce((select max(sort_order) from public.categories), 0) + 1
    );

  when 'category_remove' then
    if v_cat_id = '' then return false; end if;
    if exists (select 1 from public.vendors where category = v_cat_id) then return false; end if;
    delete from public.categories where id = v_cat_id;
    if not found then return false; end if;

  else
    return false;
  end case;
  return true;
end $$;
