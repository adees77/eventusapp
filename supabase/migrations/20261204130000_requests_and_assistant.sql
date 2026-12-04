-- 1) Booking requests without online payment (until FreedomPay is switched on): the client sends the
--    booking to the vendor, it holds its units until the vendor answers (not only 15 minutes).
-- 2) The vendor's AI assistant answers in the chat from our server: it reads the thread and posts its
--    reply through two functions guarded by the server-only panel secret (no service-role key needed).

alter table public.bookings add column if not exists requested_at timestamptz;

create or replace function public._units_taken(p_offer uuid, p_date date, p_exclude uuid default null) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select units from public.availability_blocks where offer_id = p_offer and date = p_date), 0)
       + coalesce((
           select sum(qty)::int from public.bookings
           where offer_id = p_offer and date = p_date and id is distinct from p_exclude
             and (status in ('prepaid', 'confirmed', 'completed')
                  or (status = 'pending' and (requested_at is not null or created_at > now() - interval '15 minutes')))
         ), 0)
$$;

create or replace function public.request_booking(p_booking uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._uid();
  b public.bookings := public._lock_booking(p_booking);
  conv uuid;
begin
  if b.client_id <> me or b.status <> 'pending' or b.escrow_state <> 'none' then perform public._deny('requestBooking'); end if;
  conv := public.ensure_conversation(b.vendor_id, b.id);
  if b.requested_at is null then
    update public.bookings set requested_at = now() where id = b.id;
    perform public._system_message(b.id, 'booking_requested');
    perform public._notify((select owner_id from public.vendors where id = b.vendor_id), 'booking_new',
      'Новая заявка на бронь — подтвердите или отклоните её в чате', 'New booking request — confirm or decline it in the chat',
      '/messages/' || conv);
  end if;
  return conv;
end $$;

-- the panel secret check, shared by the server-only functions
create or replace function public._panel_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_secret is not null and length(p_secret) >= 32 and exists (
    select 1 from admin_panel.secrets s where s.name = 'panel' and s.sha256 = encode(extensions.digest(p_secret, 'sha256'), 'hex'))
$$;

-- What the assistant needs to decide whether to answer: the thread, who the client is, the switch
create or replace function public.assistant_context(p_secret text, p_conversation uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.conversations;
  v public.vendors;
begin
  if not public._panel_secret_ok(p_secret) then return null; end if;
  select * into c from public.conversations where id = p_conversation;
  if not found then return null; end if;
  select * into v from public.vendors where id = c.vendor_id;
  return jsonb_build_object(
    'client_id', c.client_id,
    'owner_id', v.owner_id,
    'vendor_id', v.id,
    'ai_assistant', v.ai_assistant,
    'client_blocked', (select blocked from public.profiles where id = c.client_id),
    'client_name', (select name from public.profiles where id = c.client_id),
    'last_owner_message_at', (select max(created_at) from public.messages m where m.conversation_id = c.id and m.sender_id = v.owner_id and not m.ai and not m.system),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('from', case when x.sender_id = c.client_id then 'client' else 'vendor' end, 'text', x.text) order by x.created_at)
      from (select * from public.messages m where m.conversation_id = c.id and not m.system order by m.created_at desc limit 30) x
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.assistant_post_reply(p_secret text, p_conversation uuid, p_text text, p_offer_ids text[] default '{}')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  m uuid;
begin
  if not public._panel_secret_ok(p_secret) then return null; end if;
  select v.owner_id into owner from public.conversations c join public.vendors v on v.id = c.vendor_id where c.id = p_conversation;
  if owner is null or btrim(coalesce(p_text, '')) = '' then return null; end if;
  insert into public.messages (conversation_id, sender_id, text, ai, offer_ids)
  values (p_conversation, owner, left(btrim(p_text), 4000), true, coalesce(p_offer_ids[1:3], '{}'))
  returning id into m;
  return m;
end $$;

-- the AI flag may only come from the server: API writes (anon/authenticated) are refused,
-- writes made inside our server functions (and the service role) pass
create or replace function public.guard_message_ai() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.ai or coalesce(array_length(new.offer_ids, 1), 0) > 0) and current_user in ('anon', 'authenticated') then
    raise exception 'ai messages are written by the server';
  end if;
  return new;
end $$;

revoke execute on function public.request_booking(uuid) from public, anon, authenticated;
grant execute on function public.request_booking(uuid) to authenticated;
revoke execute on function public._panel_secret_ok(text) from public, anon, authenticated;
revoke execute on function public.assistant_context(text, uuid) from public, anon, authenticated;
revoke execute on function public.assistant_post_reply(text, uuid, text, text[]) from public, anon, authenticated;
-- called by our server with the publishable key: the secret, not the role, is the guard
grant execute on function public.assistant_context(text, uuid) to anon;
grant execute on function public.assistant_post_reply(text, uuid, text, text[]) to anon;
revoke execute on function public.guard_message_ai() from public, anon, authenticated;
