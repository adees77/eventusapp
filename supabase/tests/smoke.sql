-- EVENTUS — end-to-end check of the migrations, run as real roles (anon / authenticated / service).
-- Runs inside a transaction and rolls back: nothing stays in the database.
--   supabase MCP: execute_sql with this file;  CLI: psql "$DB_URL" -f supabase/tests/smoke.sql
-- A failed check aborts with "FAIL: …"; success ends with the notice "smoke: all checks passed".
begin;

do $$
declare
  c1 uuid := gen_random_uuid();  -- client
  c2 uuid := gen_random_uuid();  -- client
  c3 uuid := gen_random_uuid();  -- client
  vo uuid := gen_random_uuid();  -- becomes a vendor
  beginner uuid := gen_random_uuid();
  explorer uuid := gen_random_uuid();
  ad uuid := gen_random_uuid();  -- admin
  res jsonb; vid uuid; oid uuid; pid uuid; b1 uuid; b2 uuid; conv uuid; st text; n int; ok boolean; pay uuid; pay2 uuid;
  panel_secret text := repeat('smoke', 8);
  unpaid_conv uuid; handoff_message uuid; handoff_reply uuid; handoff_ticket uuid;
  broadcast uuid := gen_random_uuid();
  letter uuid; second_letter uuid; report jsonb; draft_booking uuid; draft_offer uuid; promoted_post uuid;
  d1 date := current_date + 30;
  d2 date := current_date + 31;
begin
  -- internal and webhook-only functions are not reachable through /rest/v1/rpc
  assert not has_function_privilege('anon', 'public._release(public.bookings)', 'execute'), 'FAIL: anon can call _release';
  assert not has_function_privilege('authenticated', 'public._release(public.bookings)', 'execute'), 'FAIL: user can call _release';
  assert not has_function_privilege('authenticated', 'public.confirm_booking_payment(uuid, text)', 'execute'), 'FAIL: user can mark paid';
  assert not has_function_privilege('authenticated', 'public.auto_release_due_deals()', 'execute'), 'FAIL: user can run auto-release';
  assert not has_function_privilege('anon', 'public.create_booking(uuid, date, int, uuid, text)', 'execute'), 'FAIL: anon can book';
  assert has_function_privilege('anon', 'public.offer_availability(uuid, date, date)', 'execute'), 'FAIL: anon availability';

  insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values
    (c1, 'c1@test.kg', '{"full_name":"Айгерим"}', '{"provider":"email"}'),
    (c2, 'c2@test.kg', '{}', '{"provider":"google"}'),
    (c3, 'c3@test.kg', '{}', '{"provider":"email"}'),
    (beginner, 'beginner@signup-test.kg', '{}', '{"provider":"email"}'),
    (explorer, 'explorer@signup-test.kg', '{}', '{"provider":"email"}'),
    (vo, 'vo@test.kg', '{"name":"Бакыт"}', '{"provider":"email"}'),
    (ad, 'ad@test.kg', '{}', '{"provider":"email"}');
  update public.profiles set role = 'admin' where id = ad;
  assert (select name from public.profiles where id = c1) = 'Айгерим', 'FAIL: profile trigger name';
  assert (select auth_provider from public.profiles where id = c2) = 'google', 'FAIL: profile trigger provider';

  perform set_config('request.jwt.claims', json_build_object('sub', explorer, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.complete_client_onboarding('{"skipEvent":true}');
  perform public.complete_client_onboarding('{"skipEvent":true}');
  assert exists (select 1 from public.profiles where id = explorer and role = 'client' and not needs_onboarding), 'FAIL: client signup did not finish';
  assert not exists (select 1 from public.events where client_id = explorer), 'FAIL: client signup created an event';

  perform set_config('request.jwt.claims', json_build_object('sub', beginner, 'role', 'authenticated')::text, true);
  res := public.sign_up_vendor('{"name":"New business","category":"traditional","city":"bishkek"}');
  vid := (res ->> 'vendorId')::uuid;
  assert exists (select 1 from public.profiles where id = beginner and role = 'vendor' and not needs_onboarding), 'FAIL: minimal vendor signup did not finish';
  assert exists (select 1 from public.vendors where id = vid and category = 'traditional'), 'FAIL: missing minimal vendor';
  assert not exists (select 1 from public.offers where vendor_id = vid), 'FAIL: minimal signup created an offer';
  assert not exists (select 1 from public.posts where vendor_id = vid), 'FAIL: minimal signup created a post';
  res := public.sign_up_vendor('{"name":"New business","category":"traditional","city":"bishkek",
    "offer":{"title":"New service","price":500,"unit":{"ru":"услуга","en":"service"}}}');
  assert (res ->> 'vendorId')::uuid = vid, 'FAIL: offer signup did not reuse vendor';
  assert (res ->> 'offerId') is not null, 'FAIL: vendor could not add offer without description or photos';
  assert not has_function_privilege('anon', 'public.set_cabinet_role(public.user_role)', 'execute'), 'FAIL: anonymous switch';
  perform public.set_cabinet_role('client');
  assert exists (select 1 from public.profiles where id = beginner and role = 'client'), 'FAIL: switch to client';
  assert exists (select 1 from public.vendors where id = vid and owner_id = beginner), 'FAIL: switch removed vendor';
  begin perform public.create_booking((res ->> 'offerId')::uuid, d1, 1); raise exception 'FAIL: vendor can book own offer';
  exception when insufficient_privilege then null; end;
  begin perform public.ensure_conversation(vid); raise exception 'FAIL: vendor can start chat with self';
  exception when insufficient_privilege then null; end;
  begin perform public.set_cabinet_role('admin'); raise exception 'FAIL: switch to admin permitted';
  exception when insufficient_privilege then null; end;
  perform public.set_cabinet_role('vendor');
  assert exists (select 1 from public.profiles where id = beginner and role = 'vendor'), 'FAIL: switch to vendor';
  assert (res ->> 'postId') is null, 'FAIL: vendor signup published an empty post';
  perform set_config('role', 'none', true);

  -- ── vendor sign-up, one transaction ──
  perform set_config('request.jwt.claims', json_build_object('sub', vo, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  res := public.sign_up_vendor('{"ownerName":"Бакыт","name":"Алтын Кортеж","category":"cars","city":"bishkek","tagline":"Кортежи","phone":"+996555",
    "specs":{},"photos":["https://x/1.jpg"],"offer":{"title":"Mercedes","price":10000,"unit":{"ru":"авто","en":"car"}}}');
  vid := (res ->> 'vendorId')::uuid; oid := (res ->> 'offerId')::uuid; pid := (res ->> 'postId')::uuid;
  assert (select role from public.profiles where id = vo) = 'vendor', 'FAIL: sign-up role';
  -- retry reuses the vendor
  res := public.sign_up_vendor('{"name":"Алтын Кортеж","category":"cars","tagline":"x","photos":[],"offer":{"title":"B","price":1,"unit":{"ru":"a","en":"a"}}}');
  assert (res ->> 'vendorId')::uuid = vid, 'FAIL: sign-up retry made a second vendor';
  assert (select count(*) from public.offers where vendor_id = vid) = 1, 'FAIL: sign-up retry duplicated the offer';
  assert (select cardinality(portfolio) from public.vendors where id = vid) = 1, 'FAIL: sign-up retry wiped the portfolio';
  -- guards: no self-verification, no self-promotion
  begin update public.vendors set verified = true where id = vid; raise exception 'FAIL: vendor set verified' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  begin update public.profiles set role = 'admin' where id = vo; raise exception 'FAIL: user set own role' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  begin update public.posts set promoted = true where id = pid;
    raise exception 'FAIL: vendor promoted their own post';
  exception when insufficient_privilege then null; end;
  -- allowed: own offer fields
  update public.offers set total_units = 2, price = 10000 where id = oid;
  get diagnostics n = row_count; assert n = 1, 'FAIL: owner offer update';
  begin update public.vendors set prepay_percent = (prepay_percent + 1) % 101 where id = vid;
    raise exception 'FAIL: vendor set own prepayment' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);
  update public.platform_settings set default_prepay_percent = 31;
  assert (select prepay_percent from public.vendors where id = vid) = 31, 'FAIL: admin prepayment did not reach existing vendor';
  update public.platform_settings set default_prepay_percent = 30, fee_mode = 'percent', fee_percent = 5;

  -- ── bookings: availability under lock ──
  perform set_config('request.jwt.claims', json_build_object('sub', c1, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  b1 := (public.create_booking(oid, d1, 2)).id;
  assert (select prepay_amount from public.bookings where id = b1) = 6000, 'FAIL: prepay 30% of 20000';
  begin insert into public.transactions (kind, amount) values ('payout', 1); raise exception 'FAIL: client wrote ledger' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  begin update public.bookings set status = 'completed' where id = b1; raise exception 'FAIL: client updated booking' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);
  update public.platform_settings set default_prepay_percent = 25;
  assert (select prepay_amount from public.bookings where id = b1) = 6000, 'FAIL: settings changed a stored prepayment';
  update public.platform_settings set default_prepay_percent = 30;

  perform set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.create_booking(oid, d1, 1); raise exception 'FAIL: overbooking allowed' using errcode = 'T0001';
  exception when sqlstate 'P0001' then null; end;
  assert (select count(*) from public.bookings) = 0, 'FAIL: client sees others bookings';
  perform set_config('role', 'none', true);

  perform set_config('role', 'anon', true);
  assert (select free from public.offer_availability(oid, d1, d1)) = 0, 'FAIL: availability after booking';
  assert (select count(*) from public.vendors where id = vid) = 1, 'FAIL: anon catalog';
  begin perform 1 from public.bookings; raise exception 'FAIL: anon read bookings' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);

  -- ── payment: client starts, FreedomPay webhook (service) → escrow held ──
  assert not has_function_privilege('authenticated', 'public.payment_succeeded(uuid, text, numeric, text, text, boolean)', 'execute'), 'FAIL: user can mark payment paid';
  assert not has_function_privilege('anon', 'public.start_payment(uuid)', 'execute'), 'FAIL: anon can start payment';
  perform set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin perform public.start_payment(b1); raise exception 'FAIL: paid for someone else''s booking' using errcode = 'T0001';
  exception when sqlstate 'P0002' then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', c1, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  pay := (select payment_id from public.start_payment(b1));
  pay2 := (select payment_id from public.start_payment(b1));
  assert (select amount from public.payments where id = pay) = 6000, 'FAIL: payment amount = prepay';
  begin update public.payments set status = 'paid' where id = pay; raise exception 'FAIL: client updated payment' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);

  perform public.attach_payment(pay, 'fp-1', 'https://pay.example/1', true);
  assert public.payment_check(pay, 'fp-1', 6000, 'kgs'), 'FAIL: payment check ok';
  assert not public.payment_check(pay, 'fp-1', 5999, 'KGS'), 'FAIL: payment check wrong sum';
  res := public.payment_succeeded(pay, 'fp-1', 6000, 'KGS', '4400-44XX-XXXX-4444', true);
  assert res ->> 'outcome' = 'ok', 'FAIL: payment succeeded';
  conv := (res ->> 'conversation')::uuid;
  assert public.payment_succeeded(pay, 'fp-1', 6000, 'KGS', null, true) ->> 'outcome' = 'duplicate', 'FAIL: webhook retry';
  assert public.payment_succeeded(pay, 'fp-other', 6000, 'KGS', null, true) ->> 'outcome' = 'unknown', 'FAIL: foreign payment id';
  -- a second attempt paid after the booking is already held → money goes back
  perform public.attach_payment(pay2, 'fp-2', 'https://pay.example/2', true);
  assert not public.payment_check(pay2, 'fp-2', 6000, 'KGS'), 'FAIL: check after paid';
  assert public.payment_succeeded(pay2, 'fp-2', 6000, 'KGS', null, true) ->> 'outcome' = 'refund', 'FAIL: double payment refunded';
  assert (select status from public.payments where id = pay2) = 'refund_pending', 'FAIL: refund pending';
  perform public.payment_closed(pay2, 'refunded');
  assert (select count(*) from public.transactions where booking_id = b1 and kind = 'hold') = 1, 'FAIL: single hold';

  perform set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  assert (select count(*) from public.payments) = 0, 'FAIL: client sees others payments';
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', json_build_object('sub', vo, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  assert (select count(*) from public.payments where booking_id = b1) = 2, 'FAIL: vendor sees booking payments';
  assert (select count(*) from public.payment_events) = 0, 'FAIL: vendor reads payment events';
  perform set_config('role', 'none', true);
  assert (select escrow_state from public.bookings where id = b1) = 'held', 'FAIL: escrow held';
  assert (select count(*) from public.transactions where booking_id = b1 and kind = 'hold' and amount = 6000) = 1, 'FAIL: hold entry';
  assert exists (select 1 from public.messages where conversation_id = conv and system and text = 'escrow_held'), 'FAIL: system message';
  assert exists (select 1 from public.notifications where user_id = vo and kind = 'booking_new'), 'FAIL: vendor notified';

  -- ── chat ──
  perform set_config('request.jwt.claims', json_build_object('sub', c1, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.messages (conversation_id, sender_id, text) values (conv, c1, 'Здравствуйте');
  -- only the server may mark a message as written by the vendor's AI assistant
  begin insert into public.messages (conversation_id, sender_id, text, ai) values (conv, c1, 'fake', true); raise exception 'FAIL: client posted an AI message' using errcode = 'T0001';
  exception when raise_exception or insufficient_privilege then null; end;
  st := public.confirm_deal(b1);
  assert st = 'held', 'FAIL: one-side confirm';
  perform set_config('role', 'none', true);
  assert exists (select 1 from public.notifications where user_id = vo and kind = 'message'), 'FAIL: message notification';
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  insert into public.messages (conversation_id, sender_id, text, ai, offer_ids) values (conv, vo, 'Цена — 6000 сом', true, array[oid::text]);
  assert exists (select 1 from public.messages where conversation_id = conv and ai and sender_id = vo), 'FAIL: server AI message';
  assert (select ai_assistant from public.vendors where id = vid), 'FAIL: assistant on by default';
  assert (select hide_prices from public.platform_settings), 'FAIL: prices hidden by default';

  perform set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  assert (select count(*) from public.messages where conversation_id = conv) = 0, 'FAIL: outsider reads chat';
  begin insert into public.messages (conversation_id, sender_id, text) values (conv, c2, 'spam'); raise exception 'FAIL: outsider wrote chat' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  begin perform public.confirm_deal(b1); raise exception 'FAIL: outsider confirmed deal' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);

  -- ── release announcements: audience, recent activity and idempotency ──
  insert into admin_panel.secrets(name,sha256)
  values ('panel',encode(extensions.digest(panel_secret,'sha256'),'hex'))
  on conflict (name) do update set sha256 = excluded.sha256;
  update public.profiles set last_active_at = now() where id in (c1,vo);
  assert public.admin_release_notice(repeat('x',40),'smoke-release','all',30,true,true) is null, 'FAIL: release without admin secret';
  assert public.admin_release_notice(panel_secret,'smoke-release','client',7,false,true) = 1, 'FAIL: active client preview';
  assert public.admin_release_notice(panel_secret,'smoke-release','client',7,true,true) = 1, 'FAIL: client release sent';
  assert public.admin_release_notice(panel_secret,'smoke-release','all',7,true,false) = 1, 'FAIL: release duplicates or vendor missed';
  assert public.admin_release_notice(panel_secret,'smoke-release','all',7,true,false) = 0, 'FAIL: release retry duplicate';
  assert exists (select 1 from public.notifications where user_id=vo and href='/vendor/assistant?release=smoke-release'), 'FAIL: release to vendor assistant';
  assert not exists (select 1 from public.notifications where user_id=c2 and href like '%release=smoke-release'), 'FAIL: release reached inactive client';

  -- Admin chat broadcasts use the selected recipients, and replies refer to one exact copy.
  update public.profiles set last_active_at=now() - interval '45 days' where id=beginner;
  assert public.admin_support_broadcast_audience(repeat('x',40),'all','all',30,null,null) is null;
  res := public.admin_support_broadcast_audience(panel_secret,'vendor','inactive',30,0,0);
  assert exists(select 1 from jsonb_array_elements(res) x where x->>'id'=beginner::text), 'FAIL: inactive vendor with no posts omitted';
  assert not exists(select 1 from jsonb_array_elements(res) x where x->>'id'=vo::text), 'FAIL: active vendor matched inactive filter';
  select o.id into strict draft_offer from public.offers o join public.vendors v on v.id=o.vendor_id where v.owner_id=beginner;
  perform set_config('request.jwt.claims', json_build_object('sub',c3,'role','authenticated')::text,true);
  perform set_config('role','authenticated',true);
  draft_booking := (public.create_booking(draft_offer,d1+60,1)).id;
  perform set_config('role','none',true);
  res := public.admin_support_broadcast_audience(panel_secret,'vendor','inactive',30,0,0);
  assert exists(select 1 from jsonb_array_elements(res) x where x->>'id'=beginner::text), 'FAIL: booking draft counted as request';
  update public.bookings set requested_at=now() where id=draft_booking;
  res := public.admin_support_broadcast_audience(panel_secret,'vendor','inactive',30,0,0);
  assert not exists(select 1 from jsonb_array_elements(res) x where x->>'id'=beginner::text), 'FAIL: submitted request ignored';
  assert public.eventus_push_preference(panel_secret,c1,'enable','https://fcm.googleapis.com/fcm/send/smoke-broadcast',
    'client-test-key','client-test-auth','ru');
  assert public.admin_support_broadcast_send(panel_secret,broadcast,array[c1,c2,ad,c2],'Test broadcast',
    array['data:image/jpeg;base64,/9j/2Q==']) = 2, 'FAIL: wrong broadcast recipients';
  assert public.admin_support_broadcast_send(panel_secret,broadcast,array[c1,c2],'Retried broadcast','{}') = 2, 'FAIL: broadcast retry';
  select id into strict letter from public.support_messages where user_id=c1 and broadcast_id=broadcast;
  select id into strict second_letter from public.support_messages where user_id=c2 and broadcast_id=broadcast;
  assert exists(select 1 from admin_panel.push_deliveries where user_id=c1 and kind='broadcast' and href='/support/chat?reply=' || letter),
    'FAIL: opted-in recipient push missing';
  assert not exists(select 1 from public.support_messages where user_id in (c3,ad) and broadcast_id=broadcast), 'FAIL: unselected recipient';
  perform set_config('request.jwt.claims',json_build_object('sub',c1,'role','authenticated')::text,true);
  perform set_config('role','authenticated',true);
  assert jsonb_array_length(public.support_broadcast_photos(letter)) = 1, 'FAIL: own broadcast photo';
  assert jsonb_array_length(public.support_broadcast_photos(second_letter)) = 0, 'FAIL: another recipient photo exposed';
  begin
    insert into public.support_messages(user_id,text,reply_to) values(c1,'Cross-thread reply',second_letter);
    raise exception 'FAIL: reply to another recipient allowed' using errcode='T0001';
  exception when insufficient_privilege then null; end;
  insert into public.support_messages(user_id,text) values(c1,'Ordinary support message');
  perform set_config('role','none',true);
  report := public.admin_support_broadcast_detail(panel_secret,broadcast);
  assert not exists(select 1 from jsonb_array_elements(report->'recipients') x where x->>'repliedAt' is not null),
    'FAIL: unrelated support message counted';
  perform set_config('role','authenticated',true);
  insert into public.support_messages(user_id,text,reply_to) values(c1,'Broadcast reply',letter);
  perform public.mark_support_read();
  perform set_config('role','none',true);
  report := public.admin_support_broadcast_detail(panel_secret,broadcast);
  assert exists(select 1 from jsonb_array_elements(report->'recipients') x where x->>'id'=c1::text and x->>'repliedAt' is not null and x->>'readAt' is not null),
    'FAIL: broadcast response not counted';
  assert exists(select 1 from jsonb_array_elements(report->'recipients') x where x->>'id'=c2::text and x->>'repliedAt' is null),
    'FAIL: pending recipient disappeared';
  assert exists(select 1 from jsonb_array_elements(public.admin_support_broadcast_list(panel_secret)) x where x->>'id'=broadcast::text and x->>'sent'='2' and x->>'replied'='1'),
    'FAIL: broadcast summary is inconsistent';

  -- ── prepayment gate and an unanswered question ──
  assert not (select vendor_chat_requires_payment from public.platform_settings), 'FAIL: gate on before payments ready';
  assert (public.admin_vendor_chat_gate(panel_secret,true)->>'enabled')::boolean, 'FAIL: admin could not turn on gate';
  perform set_config('request.jwt.claims', json_build_object('sub', c3, 'role', 'authenticated')::text,true);
  perform set_config('role','authenticated',true);
  unpaid_conv := public.ensure_conversation(vid,null);
  insert into public.messages(conversation_id,sender_id,text,created_at) values (unpaid_conv,c3,'Есть детские кресла?',clock_timestamp()) returning id into handoff_message;
  perform set_config('role','none',true);
  assert admin_panel.safe_assistant_answer('2027-10-10 доступны два кресла'), 'FAIL: an event date mistaken for contact details';
  assert not admin_panel.safe_assistant_answer('Звоните +996 555 123 456'), 'FAIL: contact details passed the filter';
  assert public.assistant_publish_turn(repeat('x',40),unpaid_conv,handoff_message,'Уточню', '{}',
    array['Есть детские кресла?'],'ru','Передал вопрос','Не удалось передать') is null, 'FAIL: unauthenticated handoff';
  assert public.eventus_push_preference(panel_secret,vo,'enable','https://fcm.googleapis.com/fcm/send/smoke-vendor',
    'vendor-test-key','vendor-test-auth','ky'), 'FAIL: vendor push opt-in';
  assert public.eventus_push_preference(panel_secret,c3,'enable','https://fcm.googleapis.com/fcm/send/smoke-client',
    'client-test-key','client-test-auth','ru'), 'FAIL: client push opt-in';
  assert not public.eventus_push_preference(panel_secret,c3,'enable','https://fcm.googleapis.com/fcm/send/smoke-vendor',
    'different-key','different-auth','ru'), 'FAIL: push endpoint reassigned without its keys';
  handoff_reply := public.assistant_publish_turn(panel_secret,unpaid_conv,handoff_message,'Уточню', '{}',
    array['Есть детские кресла?'],'ru','Передал вопрос','Не удалось передать');
  assert (select text from public.messages where id=handoff_reply) = 'Передал вопрос', 'FAIL: confirmed handoff not posted';
  assert public.assistant_publish_turn(panel_secret,unpaid_conv,handoff_message,'Уточню', '{}',
    array['Есть детские кресла?'],'ru','Передал вопрос','Не удалось передать') is null, 'FAIL: stale turn posted again';
  assert not public.assistant_note_question(panel_secret,unpaid_conv,'Есть детские кресла?','ru'), 'FAIL: handoff sent twice';
  assert exists (select 1 from public.notifications where user_id=vo and href='/vendor/assistant'), 'FAIL: handoff did not notify vendor';
  assert exists (select 1 from admin_panel.push_deliveries where user_id=vo and kind='question' and href='/vendor/assistant'),
    'FAIL: handoff did not queue vendor push';
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data,'{}') || '{"eventus_assistant_locale":"uz"}' where id=vo;
  select token into strict handoff_ticket from admin_panel.push_deliveries where user_id=vo and kind='question';
  assert public.eventus_push_claim(panel_secret,handoff_ticket) #>> '{subscriptions,0,locale}' = 'uz',
    'FAIL: handoff did not use assistant language';
  insert into public.messages(conversation_id,sender_id,text,created_at) values (unpaid_conv,c3,'Вопрос про контакт',clock_timestamp()) returning id into handoff_message;
  handoff_reply := public.assistant_publish_turn(panel_secret,unpaid_conv,handoff_message,'Уточню', '{}',
    array['Звоните +996 555 123 456'],'ru','Передал вопрос','Не удалось передать');
  assert (select text from public.messages where id=handoff_reply) = 'Не удалось передать', 'FAIL: unqueued handoff was confirmed';
  perform set_config('request.jwt.claims', json_build_object('sub', vo, 'role', 'authenticated')::text,true);
  perform set_config('role','authenticated',true);
  begin
    insert into public.messages(conversation_id,sender_id,text) values (unpaid_conv,vo,'Неоплачено');
    raise exception 'FAIL: vendor wrote before payment' using errcode='T0001';
  exception when insufficient_privilege then null; end;
  begin
    perform public.vendor_edit_assistant_knowledge(vid,'Есть детские кресла?','Напишите в Telegram @example',null);
    raise exception 'FAIL: unsafe handoff' using errcode='T0001';
  exception when sqlstate '22023' then null; end;
  perform public.vendor_edit_assistant_knowledge(vid,'Есть детские кресла?','Да, два детских кресла входят в цену.',null);
  perform public.vendor_edit_assistant_knowledge(vid,'Есть детские кресла?','Да, два детских кресла входят в цену.',null);
  insert into public.messages(conversation_id,sender_id,text) values (conv,vo,'Оплата подтверждена');
  perform set_config('role','none',true);
  assert (select count(*) from public.messages where conversation_id=unpaid_conv and ai
    and text='Уточнили у команды: Да, два детских кресла входят в цену.') = 1, 'FAIL: handoff answer missing or repeated';
  assert (select count(*) from admin_panel.push_deliveries where user_id=c3 and kind='answer' and href='/messages/' || unpaid_conv) = 1,
    'FAIL: client push missing or repeated';
  assert not (public.admin_vendor_chat_gate(panel_secret,false)->>'enabled')::boolean, 'FAIL: gate did not turn off';

  -- ── both confirm → release minus 5% fee; payout once ──
  perform set_config('request.jwt.claims', json_build_object('sub', vo, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  st := public.confirm_deal(b1);
  assert st = 'released', 'FAIL: release';
  assert (select amount from public.transactions where booking_id = b1 and kind = 'release') = 5700, 'FAIL: release amount';
  assert (select amount from public.transactions where booking_id = b1 and kind = 'fee') = 300, 'FAIL: fee amount';
  assert public.request_payout(vid, 999999) = 5700, 'FAIL: payout amount';
  begin perform public.request_payout(vid, 1); raise exception 'FAIL: double payout' using errcode = 'T0001';
  exception when sqlstate '22023' then null; end;
  perform set_config('role', 'none', true);

  -- ── review after a finished deal → rating ──
  perform set_config('request.jwt.claims', json_build_object('sub', c1, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.reviews (vendor_id, booking_id, author_id, author, rating, text) values (vid, b1, c1, 'fake name', 4, '{"ru":"Хорошо","en":"Хорошо"}');
  perform set_config('role', 'none', true);
  assert (select rating from public.vendors where id = vid) = 4.0 and (select reviews_count from public.vendors where id = vid) = 1, 'FAIL: rating trigger';
  assert (select author from public.reviews where booking_id = b1) = 'Айгерим', 'FAIL: author stamped';
  perform set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin insert into public.reviews (vendor_id, author_id, author, rating, text) values (vid, c2, 'x', 1, '{"ru":"x","en":"x"}');
    raise exception 'FAIL: review without a deal' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);

  -- ── dispute → admin refund ──
  perform set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  b2 := (public.create_booking(oid, d2, 1)).id;
  perform set_config('role', 'none', true);
  perform public.confirm_booking_payment(b2, 'pay-2');
  perform set_config('role', 'authenticated', true);
  perform public.open_dispute(b2, 'Не приехал');
  begin perform public.resolve_dispute(b2, 'release'); raise exception 'FAIL: client resolved dispute' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);
  assert exists (select 1 from public.notifications where user_id = ad and kind = 'escrow_disputed'), 'FAIL: admin told about dispute';
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.resolve_dispute(b2, 'refund');
  perform set_config('role', 'none', true);
  assert (select escrow_state from public.bookings where id = b2) = 'refunded', 'FAIL: refund';
  assert (select count(*) from public.transactions where booking_id = b2 and kind = 'refund' and amount = 3000) = 1, 'FAIL: refund entry';

  -- ── complaints: own content refused; 3 reports hide the post ──
  perform set_config('request.jwt.claims', json_build_object('sub', vo, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin insert into public.complaints (author_id, target, target_id, reason) values (vo, 'post', pid, 'spam');
    raise exception 'FAIL: reported own post' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('role', 'none', true);
  foreach vid in array array[c1, c2, c3] loop
    perform set_config('request.jwt.claims', json_build_object('sub', vid, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    insert into public.complaints (author_id, target, target_id, reason) values (vid, 'post', pid, 'spam');
    perform set_config('role', 'none', true);
  end loop;
  assert (select hidden from public.posts where id = pid), 'FAIL: auto-hide';
  perform set_config('role', 'anon', true);
  assert (select count(*) from public.posts where id = pid) = 0, 'FAIL: hidden post visible to anon';
  perform set_config('role', 'none', true);

  -- ── invitation: guest answers without an account ──
  perform set_config('request.jwt.claims', json_build_object('sub', c1, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.invitations (owner_id, style, occasion, design) values (c1, 'classic', 'wedding', '{}') returning id into vid;
  perform set_config('role', 'anon', true);
  assert public.public_invitation(vid) ->> 'style' = 'classic', 'FAIL: public invitation';
  assert public.public_invitation(vid) -> 'owner_id' is null, 'FAIL: owner leaked';
  perform public.submit_rsvp(vid, 'Гость', true, 2);
  perform set_config('role', 'none', true);
  assert exists (select 1 from public.notifications where user_id = c1 and kind = 'rsvp'), 'FAIL: rsvp notification';

  -- ── support chat: own thread only, never as support ──
  perform set_config('request.jwt.claims', json_build_object('sub', c1, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.support_messages (user_id, text) values (c1, 'Вопрос');
  begin insert into public.support_messages (user_id, text, from_support) values (c1, 'fake', true);
    raise exception 'FAIL: posted as support' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  begin insert into public.support_messages (user_id, text) values (c2, 'чужой');
    raise exception 'FAIL: wrote into another thread' using errcode = 'T0001';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', c2, 'role', 'authenticated')::text, true);
  assert not exists (select 1 from public.support_messages where user_id <> c2), 'FAIL: reads another thread';
  perform set_config('role', 'anon', true);
  assert public.admin_panel_support(repeat('x', 40)) is null, 'FAIL: support thread without the panel secret';
  perform set_config('role', 'none', true);

  -- A block hides the public catalog while retaining all moderation state.
  select id into vid from public.vendors where owner_id = vo;
  update public.vendors set hidden = false where id = vid;
  insert into public.posts (vendor_id, photos, caption, category)
    select vendor_id, photos, caption, category from public.posts where id = pid returning id into promoted_post;
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('role', 'anon', true);
  assert exists (select 1 from public.posts where id = promoted_post and not promoted), 'FAIL: new post promoted by default';
  assert not public.admin_panel_set_post_promoted(repeat('x', 40), promoted_post, true), 'FAIL: promotion without panel secret';
  assert public.admin_panel_set_post_promoted(panel_secret, promoted_post, true), 'FAIL: admin post promotion';
  assert exists (select 1 from public.posts where id = promoted_post and promoted), 'FAIL: promotion missing';
  assert public.admin_panel_set_blocked(panel_secret, vo, true), 'FAIL: admin account block';
  assert not exists (select 1 from public.vendors where id = vid), 'FAIL: blocked account in guest catalog';
  assert not exists (select 1 from public.posts where vendor_id = vid), 'FAIL: blocked posts in guest catalog';
  assert not exists (select 1 from public.offers where vendor_id = vid), 'FAIL: blocked offers visible to guest';
  res := public.admin_panel_snapshot(panel_secret);
  assert (res->'vendors') @> jsonb_build_array(jsonb_build_object('id', vid)), 'FAIL: admin lost blocked profile';
  assert (res->'posts') @> jsonb_build_array(jsonb_build_object('id', pid, 'hidden', true),
    jsonb_build_object('id', promoted_post, 'promoted', true)), 'FAIL: admin lost posts or moderation state';
  perform set_config('role', 'none', true);
  assert (select banned_until from auth.users where id = vo) = 'infinity'::timestamptz, 'FAIL: account can sign in after block';

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', c1, 'role', 'authenticated')::text, true);
  assert not exists (select 1 from public.vendors where id = vid), 'FAIL: blocked profile visible to client';
  assert not exists (select 1 from public.profile_cards(array[vo])), 'FAIL: blocked account card visible to client';
  assert not exists (select 1 from public.reviews where vendor_id = vid), 'FAIL: blocked vendor reviews visible to client';
  begin perform public.create_booking(oid, d1, 1); raise exception 'FAIL: client can book blocked vendor';
  exception when no_data_found then null; end;
  begin perform public.ensure_conversation(vid); raise exception 'FAIL: client can start chat with blocked vendor';
  exception when no_data_found then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', vo, 'role', 'authenticated')::text, true);
  assert not exists (select 1 from public.posts where vendor_id = vid), 'FAIL: blocked vendor still sees posts with old token';
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  assert exists (select 1 from public.posts where id = promoted_post), 'FAIL: authenticated admin lost blocked posts';

  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('role', 'anon', true);
  assert public.admin_panel_set_blocked(panel_secret, vo, false), 'FAIL: admin account unblock';
  assert exists (select 1 from public.vendors where id = vid), 'FAIL: profile stayed hidden after unblock';
  assert exists (select 1 from public.posts where id = promoted_post and promoted), 'FAIL: promoted post stayed hidden after unblock';
  assert not exists (select 1 from public.posts where id = pid), 'FAIL: unblock restored a separately hidden post';
  assert public.admin_panel_set_post_promoted(panel_secret, promoted_post, false), 'FAIL: remove post promotion';
  assert exists (select 1 from public.posts where id = promoted_post and not promoted), 'FAIL: remove promotion changed post visibility';
  perform set_config('role', 'none', true);

  -- Admins see one boolean per account, and turning off the last device changes it.
  perform set_config('role', 'anon', true);
  assert not exists (select 1 from public.admin_panel_profiles_with_push(repeat('x', 40))), 'FAIL: push status without panel secret';
  select profile into res from public.admin_panel_profiles_with_push(panel_secret) profile where profile->>'id' = vo::text;
  assert res->'push_subscribed' = 'true'::jsonb, 'FAIL: vendor push subscription missing';
  assert not (res ?| array['endpoint', 'p256dh', 'auth_key']), 'FAIL: admin push report exposes device details';
  select profile into res from public.admin_panel_profiles_with_push(panel_secret) profile where profile->>'id' = c2::text;
  assert res->'push_subscribed' = 'false'::jsonb, 'FAIL: unsubscribed client has push enabled';
  assert not public.eventus_push_preference(panel_secret, c3, 'disable', 'https://fcm.googleapis.com/fcm/send/smoke-client'),
    'FAIL: client push disable';
  select profile into res from public.admin_panel_profiles_with_push(panel_secret) profile where profile->>'id' = c3::text;
  assert res->'push_subscribed' = 'false'::jsonb, 'FAIL: push status did not follow unsubscribe';
  perform set_config('role', 'none', true);

  raise notice 'smoke: all checks passed';
end $$;

rollback;
