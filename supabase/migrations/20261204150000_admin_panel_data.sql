-- The admin panel (admin.eventusai.app) works on the real data. Its server calls two functions with
-- the server-only secret (same guard as admin_panel_profiles): one returns everything the panel shows,
-- the other performs a moderation action. They run as the function owner, so the column guards
-- (which only stop API roles) let the panel's writes through; triggers still write the system
-- messages and notifications.

create or replace function public.admin_panel_snapshot(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._panel_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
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
      -- verifying by hand settles a pending request too
      verification_state = case when p ? 'verified' then null else verification_state end,
      verification_reviewed_at = case when p ? 'verified' then now() else verification_reviewed_at end,
      name = coalesce(left(nullif(btrim(p->>'name'), ''), 80), name),
      category = coalesce((p->>'category')::public.category_id, category),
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

  else
    return false;
  end case;
  return true;
end $$;

revoke execute on function public.admin_panel_snapshot(text) from public, anon, authenticated;
revoke execute on function public.admin_panel_act(text, text, jsonb) from public, anon, authenticated;
-- the panel's server calls them with the publishable key: the secret, not the role, is the guard
grant execute on function public.admin_panel_snapshot(text) to anon;
grant execute on function public.admin_panel_act(text, text, jsonb) to anon;
