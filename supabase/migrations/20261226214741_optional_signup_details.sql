-- Let customers explore immediately and vendors complete their profile in the cabinet.
create or replace function public.complete_client_onboarding(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._uid();
  e uuid;
begin
  if (select role from public.profiles where id = me) is distinct from 'client' then perform public._deny('onboarding'); end if;
  -- The role picker completes signup without creating a placeholder event.
  if p @> '{"skipEvent": true}'::jsonb then
    update public.profiles set needs_onboarding = false, onboarded_at = coalesce(onboarded_at, now())
    where id = me and role = 'client' and needs_onboarding;
    return null;
  end if;

  update public.profiles
     set name = coalesce(nullif(left(btrim(p ->> 'name'), 80), ''), name), city = coalesce(p ->> 'city', city),
         needs_onboarding = false, onboarded_at = now()
   where id = me;
  insert into public.events (client_id, title, date, city, guests, budget, checklist)
  values (me, left(coalesce(p -> 'event' ->> 'title', 'Той'), 120), (p -> 'event' ->> 'date')::date, coalesce(p ->> 'city', 'bishkek'),
          greatest(0, coalesce((p -> 'event' ->> 'guests')::int, 0)), greatest(0, coalesce((p -> 'event' ->> 'budget')::int, 0)),
          coalesce(p -> 'checklist', '[]'))
  returning id into e;
  return e;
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
  offer_input jsonb := nullif(p -> 'offer', 'null'::jsonb);
  v_offer_title text := left(btrim(offer_input ->> 'title'), 120);
  v_offer uuid;
  v_post uuid;
begin
  v_portfolio := coalesce((select array_agg(x) from (select jsonb_array_elements_text(p -> 'portfolio') x limit 20) t), v_photos);
  if (select role from public.profiles where id = me) = 'admin' then perform public._deny('signUpVendor'); end if;
  if v_name = '' or p ->> 'category' is null or
     (offer_input is not null and
       (nullif(v_offer_title, '') is null or not coalesce(public.is_ltext(offer_input -> 'unit'), false))) then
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
  if v_offer is null and offer_input is not null then
    insert into public.offers (vendor_id, title, description, price, unit, photos)
    values (v.id,
            jsonb_build_object('ru', v_offer_title, 'en', v_offer_title),
            jsonb_build_object('ru', v_tagline, 'en', v_tagline),
            greatest(0, coalesce((offer_input ->> 'price')::int, 0)), offer_input -> 'unit', v_photos[1:1])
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
