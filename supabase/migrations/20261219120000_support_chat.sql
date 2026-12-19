-- Support chat: every client and vendor has one thread with the platform's support team, answered
-- from the admin panel (admin.eventusai.app). The user reads and writes their own thread under RLS;
-- the panel has no Supabase session, so it reads and answers through SECURITY DEFINER functions
-- guarded by the panel secret (like admin_panel_profiles). The panel can also read one client↔vendor
-- chat (a dispute, a booking) through admin_panel_conversation.

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  from_support boolean not null default false,
  text text not null check (length(btrim(text)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index support_messages_user_idx on public.support_messages (user_id, created_at);
create index support_messages_unread_idx on public.support_messages (created_at) where not from_support and read_at is null;

alter table public.support_messages enable row level security;

create policy support_messages_select on public.support_messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
-- a user writes only as themselves, never as support, never pre-read
create policy support_messages_insert on public.support_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and not from_support and read_at is null and (select public.is_active_user()));

revoke all on public.support_messages from public, anon, authenticated;
grant select, insert on public.support_messages to authenticated;

-- The user has read support's answers in their own thread
create or replace function public.mark_support_read()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.support_messages set read_at = now()
  where user_id = (select auth.uid()) and from_support and read_at is null;
$$;
revoke execute on function public.mark_support_read() from public, anon, authenticated;
grant execute on function public.mark_support_read() to authenticated;

-- The panel secret check shared by the functions below
create or replace function public.admin_panel_secret_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_secret is not null and length(p_secret) >= 32 and exists (
    select 1 from admin_panel.secrets s
    where s.name = 'panel' and s.sha256 = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  );
$$;
revoke execute on function public.admin_panel_secret_ok(text) from public, anon, authenticated;

-- Every support thread (the newest 3000 messages)
create or replace function public.admin_panel_support(p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.admin_panel_secret_ok(p_secret) then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(m) order by m.created_at)
    from (select * from public.support_messages order by created_at desc limit 3000) m
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_panel_support(text) from public, anon, authenticated;
grant execute on function public.admin_panel_support(text) to anon;

-- The panel answers a thread ('reply', with a notification for the user) or marks it read ('read')
create or replace function public.admin_panel_support_act(p_secret text, p_action text, p_user uuid, p_text text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.admin_panel_secret_ok(p_secret) or p_user is null or p_action not in ('reply', 'read') then
    return false;
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    return false;
  end if;
  update public.support_messages set read_at = now() where user_id = p_user and not from_support and read_at is null;
  if p_action = 'reply' then
    if p_text is null or length(btrim(p_text)) = 0 then
      return false;
    end if;
    insert into public.support_messages (user_id, from_support, text) values (p_user, true, left(btrim(p_text), 4000));
    insert into public.notifications (user_id, kind, text, href)
    values (p_user, 'message', jsonb_build_object('ru', 'Поддержка ответила вам', 'en', 'Support replied to you'), '/support/chat');
  end if;
  return true;
end;
$$;
revoke execute on function public.admin_panel_support_act(text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_panel_support_act(text, text, uuid, text) to anon;

-- One client↔vendor chat, read-only (disputes and bookings in the panel)
create or replace function public.admin_panel_conversation(p_secret text, p_conversation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.admin_panel_secret_ok(p_secret) or p_conversation is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(m) order by m.created_at)
    from public.messages m where m.conversation_id = p_conversation
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_panel_conversation(text, uuid) from public, anon, authenticated;
grant execute on function public.admin_panel_conversation(text, uuid) to anon;
