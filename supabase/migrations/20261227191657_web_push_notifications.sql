create extension if not exists pg_net with schema extensions;

create table admin_panel.push_key_pair (
  singleton boolean primary key default true check (singleton),
  public_key text not null,
  private_key text not null
);
create table admin_panel.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth_key text not null,
  locale text not null check (locale in ('ru','ky','uz','en'))
);
create index push_subscriptions_user on admin_panel.push_subscriptions(user_id);
create table admin_panel.push_deliveries (
  token uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('question','answer')),
  href text not null,
  created_at timestamptz not null default now()
);
alter table admin_panel.push_key_pair enable row level security;
alter table admin_panel.push_subscriptions enable row level security;
alter table admin_panel.push_deliveries enable row level security;
revoke all on admin_panel.push_key_pair, admin_panel.push_subscriptions, admin_panel.push_deliveries from public, anon, authenticated;

create function public.eventus_push_keys(p_secret text, p_public text default null, p_private text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) then return null; end if;
  if p_public is not null and p_private is not null then
    insert into admin_panel.push_key_pair(public_key,private_key) values (p_public,p_private)
    on conflict (singleton) do nothing;
  end if;
  return (select jsonb_build_object('publicKey',public_key,'privateKey',private_key) from admin_panel.push_key_pair);
end $$;

create function public.eventus_push_preference(p_secret text, p_user uuid, p_action text, p_endpoint text,
  p_p256dh text default null, p_auth text default null, p_locale text default 'ru')
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public._panel_secret_ok(p_secret), false)
    or not exists(select 1 from public.profiles where id=p_user and not blocked and role in ('client','vendor')) then return null; end if;
  if p_action = 'enable' then
    insert into admin_panel.push_subscriptions as current_subscription(endpoint,user_id,p256dh,auth_key,locale)
      values (p_endpoint,p_user,p_p256dh,p_auth,p_locale)
      on conflict(endpoint) do update set user_id=excluded.user_id, p256dh=excluded.p256dh,
        auth_key=excluded.auth_key, locale=excluded.locale
      where current_subscription.user_id=excluded.user_id or
        (current_subscription.p256dh=excluded.p256dh and current_subscription.auth_key=excluded.auth_key);
    return found;
  elsif p_action = 'disable' then
    delete from admin_panel.push_subscriptions where endpoint=p_endpoint and user_id=p_user;
    return false;
  end if;
  return exists(select 1 from admin_panel.push_subscriptions where endpoint=p_endpoint and user_id=p_user);
end $$;

create function public.eventus_push_claim(p_secret text, p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job admin_panel.push_deliveries;
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) then return null; end if;
  delete from admin_panel.push_deliveries where token=p_token and created_at > now() - interval '15 minutes'
    returning * into job;
  if not found or not exists(select 1 from public.profiles where id=job.user_id and not blocked) then return null; end if;
  return jsonb_build_object('kind',job.kind,'href',job.href,'userId',job.user_id,
    'subscriptions',coalesce((select jsonb_agg(jsonb_build_object('endpoint',endpoint,'locale',locale,
      'keys',jsonb_build_object('p256dh',p256dh,'auth',auth_key)))
      from admin_panel.push_subscriptions where user_id=job.user_id),'[]'));
end $$;

create function public.eventus_push_remove_expired(p_secret text, p_user uuid, p_endpoint text, p_p256dh text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) then return; end if;
  delete from admin_panel.push_subscriptions where user_id=p_user and endpoint=p_endpoint and p256dh=p_p256dh;
end $$;

revoke execute on function public.eventus_push_keys(text,text,text),
  public.eventus_push_preference(text,uuid,text,text,text,text,text), public.eventus_push_claim(text,uuid),
  public.eventus_push_remove_expired(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.eventus_push_keys(text,text,text),
  public.eventus_push_preference(text,uuid,text,text,text,text,text), public.eventus_push_claim(text,uuid),
  public.eventus_push_remove_expired(text,uuid,text,text) to anon;

create function admin_panel.enqueue_eventus_push(p_user uuid, p_kind text, p_href text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ticket uuid;
begin
  if not exists(select 1 from admin_panel.push_subscriptions where user_id=p_user) then return; end if;
  delete from admin_panel.push_deliveries where created_at < now() - interval '15 minutes';
  insert into admin_panel.push_deliveries(user_id,kind,href) values(p_user,p_kind,p_href) returning token into ticket;
  -- pg_net sends only after the originating database transaction commits.
  perform net.http_post(
    url := 'https://www.eventusai.app/api/push/deliver',
    body := jsonb_build_object('ticket',ticket),
    timeout_milliseconds := 10000
  );
exception when others then
  -- Keep the question, chat reply and in-app notification even if web push is unavailable.
  raise warning 'Eventus push could not be queued (%)', sqlstate;
end $$;
revoke execute on function admin_panel.enqueue_eventus_push(uuid,text,text) from public, anon, authenticated;

create function admin_panel.push_for_handoff() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform admin_panel.enqueue_eventus_push(new.user_id,'question',new.href);
  return new;
end $$;
create trigger push_for_handoff after insert on public.notifications
  for each row when (new.kind = 'message' and new.href = '/vendor/assistant')
  execute function admin_panel.push_for_handoff();
revoke execute on function admin_panel.push_for_handoff() from public, anon, authenticated;

create function admin_panel.push_for_clarification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform admin_panel.enqueue_eventus_push(c.client_id,'answer','/messages/' || c.id)
    from public.conversations c where c.id = new.conversation_id;
  return new;
end $$;
create trigger push_for_clarification after update of answered_at on admin_panel.assistant_pending_questions
  for each row when (old.answered_at is null and new.answered_at is not null)
  execute function admin_panel.push_for_clarification();
revoke execute on function admin_panel.push_for_clarification() from public, anon, authenticated;
