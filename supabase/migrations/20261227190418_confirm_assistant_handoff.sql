-- Publish the assistant's turn and queue its questions in one transaction.
create function public.assistant_publish_turn(
  p_secret text, p_conversation uuid, p_client_message uuid, p_text text,
  p_offer_ids text[], p_questions text[], p_locale text, p_confirmed_text text, p_unconfirmed_text text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations;
  v public.vendors;
  latest public.messages;
  item text;
  k text;
  queued boolean := false;
  posted uuid;
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) then return null; end if;

  -- Keep vendor → conversation lock order, as when a vendor answers a pending question.
  select vendors.* into v from public.vendors
    join public.conversations on conversations.vendor_id = vendors.id
    where conversations.id = p_conversation for update of vendors;
  if not found or not v.ai_assistant then return null; end if;

  select * into c from public.conversations where id = p_conversation and vendor_id = v.id for update;
  if not found or not exists (select 1 from public.profiles where id = c.client_id and not blocked) then return null; end if;

  select * into latest from public.messages where conversation_id = c.id and not system
    order by created_at desc, id desc limit 1;
  if latest.id is distinct from p_client_message or latest.sender_id is distinct from c.client_id
    or exists (select 1 from public.messages where conversation_id = c.id and sender_id = v.owner_id
      and not ai and not system and created_at >= now() - interval '12 hours') then return null; end if;

  if coalesce(cardinality(p_questions), 0) > 0 then
    if nullif(btrim(p_confirmed_text), '') is null or nullif(btrim(p_unconfirmed_text), '') is null then return null; end if;
    foreach item in array p_questions[1:3] loop
      k := lower(left(btrim(regexp_replace(coalesce(item, ''), '[[:space:]]+', ' ', 'g')), 300));
      if public.assistant_note_question(p_secret, c.id, item, p_locale) or exists (
        select 1 from admin_panel.assistant_pending_questions
        where conversation_id = c.id and question_key = k and answered_at is null
      ) then
        queued := true;
      end if;
    end loop;
    p_text := case when queued then p_confirmed_text else p_unconfirmed_text end;
  end if;

  if nullif(btrim(p_text), '') is null then return null; end if;
  insert into public.messages(conversation_id, sender_id, text, ai, offer_ids, created_at)
    values (c.id, v.owner_id, left(btrim(p_text), 4000), true, coalesce(p_offer_ids[1:3], '{}'), clock_timestamp())
    returning id into posted;
  return posted;
end $$;

revoke execute on function public.assistant_publish_turn(text,uuid,uuid,text,text[],text[],text,text,text) from public, anon, authenticated;
grant execute on function public.assistant_publish_turn(text,uuid,uuid,text,text[],text[],text,text,text) to anon;
