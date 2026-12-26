-- One in-app announcement per deployment and recipient, even if audiences overlap.
create unique index if not exists notifications_release_recipient
  on public.notifications (user_id, href)
  where kind = 'system' and (href like '/assistant?release=%' or href like '/vendor/assistant?release=%');

create or replace function public.admin_release_notice(
  p_secret text, p_release text, p_audience text, p_days int, p_send boolean, p_reinstall boolean
) returns int
language plpgsql security definer set search_path = '' as $$
declare
  count_sent int;
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) then return null; end if;
  if p_release is null or p_release !~ '^[A-Za-z0-9_-]{1,100}$'
     or p_audience is null or p_audience not in ('all','client','vendor')
     or p_days is null or p_days not in (0,7,30) then return null; end if;
  if not p_send then
    select count(*) into count_sent from public.profiles p
    where p.role in ('client','vendor') and not p.blocked
      and (p_audience = 'all' or p.role::text = p_audience)
      and (p_days = 0 or p.last_active_at >= now() - make_interval(days => p_days))
      and not exists (
        select 1 from public.notifications n
        where n.user_id = p.id and n.kind = 'system'
          and n.href = (case p.role when 'vendor' then '/vendor/assistant' else '/assistant' end) || '?release=' || p_release
      );
    return count_sent;
  end if;

  insert into public.notifications (user_id, kind, text, href)
  select p.id, 'system', case when p_reinstall then jsonb_build_object(
      'ru', 'Eventus обновился. Если старая иконка открывает сайт или показывает букву E, удалите её и добавьте Eventus заново.',
      'en', 'Eventus has an update. If the old icon opens a browser or shows the letter E, remove it and install Eventus again.')
    else jsonb_build_object(
      'ru', 'Доступно обновление Eventus. Чтобы увидеть изменения, откройте приложение заново.',
      'en', 'An Eventus update is available. Reopen the app to see what’s new.')
    end,
    (case p.role when 'vendor' then '/vendor/assistant' else '/assistant' end) || '?release=' || p_release
  from public.profiles p
  where p.role in ('client','vendor') and not p.blocked
    and (p_audience = 'all' or p.role::text = p_audience)
    and (p_days = 0 or p.last_active_at >= now() - make_interval(days => p_days))
  on conflict do nothing;
  get diagnostics count_sent = row_count;
  return count_sent;
end $$;

revoke execute on function public.admin_release_notice(text,text,text,int,boolean,boolean) from public, anon, authenticated;
grant execute on function public.admin_release_notice(text,text,text,int,boolean,boolean) to anon;

-- Keep conversation origins private. A vendor works with the existing AI knowledge list.
create table admin_panel.assistant_pending_questions (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  question_key text not null,
  locale text not null check (locale in ('ru','en','ky','uz')),
  answered_at timestamptz,
  primary key (conversation_id, question_key)
);
alter table admin_panel.assistant_pending_questions enable row level security;
create index assistant_pending_by_vendor on admin_panel.assistant_pending_questions(vendor_id) where answered_at is null;
revoke all on admin_panel.assistant_pending_questions from public, anon, authenticated;

create or replace function admin_panel.safe_assistant_answer(p_text text)
returns boolean language sql immutable set search_path = '' as $$
  select regexp_replace(p_text, '([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}[./][0-9]{1,2}[./][0-9]{4})',' ','g') !~* '(https?://|www\.|t\.me/|wa\.me/|@[[:alnum:]_.-]+|([0-9][[:space:]()+.-]*){8}|whats[[:space:]]*app|telegram|ватсап|телеграм|инстаграм|на карту|переведи|переводом|карт(а|у|ага).{0,12}(перевод|төлө)|bank transfer|bank account|mbank|мбанк|элсом)'
$$;
revoke execute on function admin_panel.safe_assistant_answer(text) from public, anon, authenticated;

create or replace function public.assistant_note_question(p_secret text, p_conversation uuid, p_question text, p_locale text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v public.vendors;
  q text := left(btrim(regexp_replace(coalesce(p_question, ''), '[[:space:]]+', ' ', 'g')), 300);
  k text := lower(q);
  added int;
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) or length(q) < 3 or not admin_panel.safe_assistant_answer(q) then return false; end if;
  select vendors.* into v from public.vendors
    join public.conversations c on c.vendor_id = vendors.id
    where c.id = p_conversation for update of vendors;
  if not found or not v.ai_assistant then return false; end if;
  if exists (select 1 from jsonb_array_elements(v.ai_knowledge) e where lower(e->>'q') = k and length(btrim(e->>'a')) > 0) then
    return false;
  end if;
  insert into admin_panel.assistant_pending_questions(conversation_id,vendor_id,question_key,locale)
    values (p_conversation,v.id,k,case when p_locale in ('ru','en','ky','uz') then p_locale else 'ru' end)
    on conflict do nothing;
  get diagnostics added = row_count;
  if added = 0 then return false; end if;

  if not exists (select 1 from jsonb_array_elements(v.ai_knowledge) e where lower(e->>'q') = k) then
    update public.vendors set ai_knowledge =
      (select coalesce(jsonb_agg(saved.e order by saved.ord),'[]'::jsonb)
        from (select e, ord from jsonb_array_elements(v.ai_knowledge) with ordinality as x(e,ord)
              order by (length(btrim(coalesce(e->>'a',''))) = 0) desc, ord desc limit 79) saved)
      || jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'q',q,'a','','at',now(),'source','client'))
      where id = v.id;
  end if;
  if not exists (select 1 from public.notifications n where n.user_id = v.owner_id
    and n.href = '/vendor/assistant' and not n.read and n.created_at > now() - interval '10 minutes') then
    perform public._notify(v.owner_id, 'message', 'ИИ нужна подсказка, чтобы ответить клиенту', 'Your AI needs a detail to answer a client', '/vendor/assistant');
  end if;
  return true;
end $$;

-- Preserve the RPC signature used by the previous deployment during rollout.
create or replace function public.assistant_note_question(p_secret text, p_conversation uuid, p_question text)
returns boolean language sql security definer set search_path = '' as $$
  select public.assistant_note_question(p_secret,p_conversation,p_question,'ru')
$$;

revoke execute on function public.assistant_note_question(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.assistant_note_question(text,uuid,text,text) to anon;

-- Forward only factual answers through the agent. Direct contact details and payment instructions
-- never ride on this automated path.
create or replace function admin_panel.deliver_assistant_answers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.ai_assistant then return new; end if;
  with ready as (
    select q.conversation_id, q.question_key, q.locale, left(btrim(e->>'a'),1000) as answer
    from admin_panel.assistant_pending_questions q
    join public.conversations c on c.id = q.conversation_id
    join public.profiles p on p.id = c.client_id and not p.blocked
    cross join lateral (
      select el as e from jsonb_array_elements(new.ai_knowledge) el
      where lower(el->>'q') = q.question_key limit 1
    ) found
    where q.vendor_id = new.id and q.answered_at is null
      and length(btrim(e->>'a')) >= 2
      and admin_panel.safe_assistant_answer(btrim(e->>'a'))
  ), delivered as (
    update admin_panel.assistant_pending_questions q set answered_at = now()
    from ready r where q.conversation_id = r.conversation_id and q.question_key = r.question_key and q.answered_at is null
    returning q.conversation_id, r.locale, r.answer
  )
  insert into public.messages (conversation_id,sender_id,text,ai)
    select conversation_id,new.owner_id,
      case locale when 'en' then 'The team confirmed: ' when 'ky' then 'Команда тактады: '
        when 'uz' then 'Jamoa aniqlik kiritdi: ' else 'Уточнили у команды: ' end || answer, true
    from delivered;
  return new;
end $$;
revoke execute on function admin_panel.deliver_assistant_answers() from public, anon, authenticated;
drop trigger if exists deliver_assistant_answers on public.vendors;
create trigger deliver_assistant_answers after update of ai_knowledge on public.vendors
  for each row when (old.ai_knowledge is distinct from new.ai_knowledge)
  execute function admin_panel.deliver_assistant_answers();

-- A conversation opens to the vendor only after a real payment on that exact booking. Preserve the
-- client's access and the server's AI and system messages.
alter table public.platform_settings add column if not exists vendor_chat_requires_payment boolean not null default false;

create or replace function public.can_write_marketplace_message(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c join public.vendors v on v.id = c.vendor_id
    left join public.bookings b on b.id = c.booking_id and b.client_id = c.client_id and b.vendor_id = c.vendor_id
    where c.id = p_conversation and (
      c.client_id = auth.uid()
      or (v.owner_id = auth.uid() and (
        not coalesce((select s.vendor_chat_requires_payment from public.platform_settings s), false)
        or (b.status in ('prepaid','confirmed','completed') and b.escrow_state in ('held','released','disputed')
            and b.escrow_amount > 0 and nullif(b.payment_ref,'') is not null)
      ))
    )
  )
$$;
revoke execute on function public.can_write_marketplace_message(uuid) from public, anon, authenticated;
grant execute on function public.can_write_marketplace_message(uuid) to authenticated;
alter policy messages_insert on public.messages to authenticated
  with check (sender_id = (select auth.uid()) and not system and (select public.is_active_user())
    and public.can_write_marketplace_message(conversation_id));

create or replace function public.admin_vendor_chat_gate(p_secret text, p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  value boolean;
  has_deposit boolean;
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) then return null; end if;
  select vendor_chat_requires_payment, default_prepay_percent > 0 into value, has_deposit from public.platform_settings;
  if p_enabled is not null and (not p_enabled or has_deposit) then
    update public.platform_settings set vendor_chat_requires_payment = p_enabled;
    value := p_enabled;
  end if;
  return jsonb_build_object('enabled',value,'has_deposit',has_deposit);
end $$;
revoke execute on function public.admin_vendor_chat_gate(text,boolean) from public, anon, authenticated;
grant execute on function public.admin_vendor_chat_gate(text,boolean) to anon;

-- Atomic writes of a single learned answer. A stale profile edit cannot overwrite a newly queued question.
create or replace function public.vendor_edit_assistant_knowledge(
  p_vendor uuid, p_question text, p_answer text, p_remove text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v public.vendors;
  q text := left(btrim(regexp_replace(coalesce(p_question,''), '[[:space:]]+', ' ', 'g')), 300);
  a text := left(btrim(coalesce(p_answer,'')), 1000);
  existing jsonb;
  entries jsonb;
begin
  select * into v from public.vendors where id = p_vendor and owner_id = auth.uid() for update;
  if not found or not public.is_active_user() then raise insufficient_privilege; end if;
  if p_remove is not null then
    update public.vendors set ai_knowledge =
      (select coalesce(jsonb_agg(e),'[]'::jsonb) from jsonb_array_elements(v.ai_knowledge) e where e->>'id' <> p_remove)
      where id = v.id returning ai_knowledge into entries;
    return entries;
  end if;

  if length(q) < 3 or length(a) < 2 then raise exception 'invalid assistant answer' using errcode = '22023'; end if;
  select e into existing from jsonb_array_elements(v.ai_knowledge) e where lower(e->>'q') = lower(q) limit 1;
  if exists (select 1 from admin_panel.assistant_pending_questions where vendor_id=v.id and question_key=lower(q) and answered_at is null)
    and not admin_panel.safe_assistant_answer(a) then
    raise exception 'invalid assistant answer' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(e order by ord),'[]'::jsonb) into entries from (
    select e,ord from jsonb_array_elements(v.ai_knowledge) with ordinality as x(e,ord)
    where lower(e->>'q') <> lower(q)
    order by (length(btrim(coalesce(e->>'a',''))) = 0) desc, ord desc limit 79
  ) kept;
  update public.vendors set ai_knowledge = entries || jsonb_build_array(
    coalesce(existing, jsonb_build_object('id',gen_random_uuid()::text,'q',q,'source','vendor')) || jsonb_build_object('a',a,'at',now()))
    where id = v.id returning ai_knowledge into entries;
  return entries;
end $$;
revoke execute on function public.vendor_edit_assistant_knowledge(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.vendor_edit_assistant_knowledge(uuid,text,text,text) to authenticated;
