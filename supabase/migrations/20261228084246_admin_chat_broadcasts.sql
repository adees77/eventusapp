create table admin_panel.support_broadcasts (
  id uuid primary key,
  text text not null check (length(text) between 1 and 4000),
  photos text[] not null default '{}' check (cardinality(photos) <= 3),
  created_at timestamptz not null default now()
);
alter table admin_panel.support_broadcasts enable row level security;
revoke all on admin_panel.support_broadcasts from public, anon, authenticated;

alter table public.support_messages
  add column broadcast_id uuid references admin_panel.support_broadcasts(id),
  add column reply_to uuid references public.support_messages(id) on delete set null,
  add column photo_count smallint not null default 0 check (photo_count between 0 and 3);
create unique index support_broadcast_recipient_idx on public.support_messages(broadcast_id, user_id) where broadcast_id is not null;
create index support_message_reply_idx on public.support_messages(reply_to) where reply_to is not null;

create function public.stamp_support_broadcast_reply() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  return new;
end $$;
create trigger stamp_support_broadcast_reply before insert on public.support_messages
  for each row when (not new.from_support and new.reply_to is not null)
  execute function public.stamp_support_broadcast_reply();
revoke execute on function public.stamp_support_broadcast_reply() from public, anon, authenticated;

create function public.support_broadcast_reply_allowed(p_message uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.support_messages m
    where m.id = p_message and m.user_id = auth.uid() and m.from_support and m.broadcast_id is not null
  )
$$;
revoke execute on function public.support_broadcast_reply_allowed(uuid) from public, anon, authenticated;
grant execute on function public.support_broadcast_reply_allowed(uuid) to authenticated;
alter policy support_messages_insert on public.support_messages to authenticated with check (
  user_id = (select auth.uid()) and not from_support and read_at is null and (select public.is_active_user())
  and broadcast_id is null and photo_count = 0 and (reply_to is null or public.support_broadcast_reply_allowed(reply_to))
);

create function public.admin_support_broadcast_audience(
  p_secret text, p_role text, p_activity text, p_days integer, p_max_posts integer, p_max_requests integer
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := now() - make_interval(days => p_days);
begin
  if not coalesce(public.admin_panel_secret_ok(p_secret), false)
    or p_role not in ('all','client','vendor') or p_activity not in ('all','active','inactive') or p_days not in (7,30,90) then return null; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(a) order by a.name, a.id)
    from (
      select p.id,
        coalesce(nullif(v.name,''),nullif(p.name,''),p.email,'—') as name,
        p.email, case when v.id is not null or p.role='vendor' then 'vendor' else 'client' end as role,
        p.last_active_at as "lastActiveAt", posts.n as posts, requests.n as requests
      from public.profiles p
      left join public.vendors v on v.owner_id=p.id
      left join lateral (
        select count(*)::int as n from public.posts where vendor_id=v.id and not hidden and created_at >= since
      ) posts on v.id is not null
      left join lateral (
        select count(*)::int as n from public.bookings where vendor_id=v.id and created_at >= since
      ) requests on v.id is not null
      where p.role in ('client','vendor') and not p.blocked
        and (p_role='all' or (p_role='vendor')=(v.id is not null or p.role='vendor'))
        and (p_activity='all'
          or (p_activity='active' and p.last_active_at >= since)
          or (p_activity='inactive' and (p.last_active_at is null or p.last_active_at < since)))
        and (p_role<>'vendor' or p_max_posts is null or coalesce(posts.n,0) <= p_max_posts)
        and (p_role<>'vendor' or p_max_requests is null or coalesce(requests.n,0) <= p_max_requests)
    ) a
  ),'[]'::jsonb);
end $$;

create function public.admin_support_broadcast_send(p_secret text, p_id uuid, p_users uuid[], p_text text, p_photos text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  body text := btrim(coalesce(p_text,''));
  photos text[] := coalesce(p_photos,'{}');
  recipients uuid[];
  sent integer;
begin
  if not coalesce(public.admin_panel_secret_ok(p_secret),false)
    or p_id is null or length(body) not between 1 and 4000 or cardinality(photos) > 3
    or exists(select 1 from unnest(photos) f where char_length(f)>300000 or f is null or f !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$') then
    return null;
  end if;
  if exists(select 1 from admin_panel.support_broadcasts where id=p_id) then
    return (select count(*)::int from public.support_messages where broadcast_id=p_id);
  end if;
  -- The exact list approved in the composer. Users blocked or removed since preview are skipped.
  select array_agg(id) into recipients from public.profiles
    where id=any(p_users) and role in ('client','vendor') and not blocked;
  if recipients is null then return 0; end if;
  insert into admin_panel.support_broadcasts(id,text,photos) values(p_id,body,photos)
    on conflict(id) do nothing;
  if not found then
    return (select count(*)::int from public.support_messages where broadcast_id=p_id);
  end if;

  with posted as (
    insert into public.support_messages(user_id,from_support,text,broadcast_id,photo_count)
    select id,true,body,p_id,cardinality(photos) from unnest(recipients) as target(id)
    returning id,user_id
  )
  insert into public.notifications(user_id,kind,text,href)
  select user_id,'message',jsonb_build_object('ru','Новое сообщение от Eventus','en','New message from Eventus'),
    '/support/chat?reply=' || id
  from posted;
  get diagnostics sent = row_count;
  return sent;
end $$;

create function public.admin_support_broadcast_list(p_secret text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.admin_panel_secret_ok(p_secret),false) then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id',b.id,'text',left(b.text,180),'createdAt',b.created_at,
      'sent',counts.sent,'replied',counts.replied) order by b.created_at desc)
    from (select * from admin_panel.support_broadcasts order by created_at desc limit 100) b
    cross join lateral (
      select count(*) as sent, count(*) filter (where exists(select 1 from public.support_messages r where r.reply_to=m.id)) as replied
      from public.support_messages m where m.broadcast_id=b.id
    ) counts
  ),'[]'::jsonb);
end $$;

create function public.admin_support_broadcast_detail(p_secret text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.admin_panel_secret_ok(p_secret),false) then return null; end if;
  return (
    select jsonb_build_object('id',b.id,'text',b.text,'createdAt',b.created_at,'photos',to_jsonb(b.photos),'recipients',
      coalesce((
        select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(nullif(v.name,''),nullif(p.name,''),p.email,'—'),
          'email',p.email,'readAt',m.read_at,'repliedAt',replies.last_at) order by coalesce(v.name,p.name),p.id)
        from public.support_messages m join public.profiles p on p.id=m.user_id
        left join public.vendors v on v.owner_id=p.id
        left join lateral (select max(r.created_at) as last_at from public.support_messages r where r.reply_to=m.id) replies on true
        where m.broadcast_id=b.id
      ),'[]'))
    from admin_panel.support_broadcasts b where b.id=p_id
  );
end $$;

-- Photos are stored once. Each user can fetch only attachments from their own support message.
create function public.support_broadcast_photos(p_message uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select to_jsonb(b.photos) from public.support_messages m
    join admin_panel.support_broadcasts b on b.id=m.broadcast_id
    where m.id=p_message and m.user_id=auth.uid() and (select public.is_active_user())
  ),'[]'::jsonb)
$$;
revoke execute on function public.support_broadcast_photos(uuid) from public, anon, authenticated;
grant execute on function public.support_broadcast_photos(uuid) to authenticated;

create function public.admin_support_broadcast_photos(p_secret text, p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when coalesce(public.admin_panel_secret_ok(p_secret),false)
    then (select to_jsonb(photos) from admin_panel.support_broadcasts where id=p_id) end
$$;

revoke execute on function public.admin_support_broadcast_audience(text,text,text,integer,integer,integer),
 public.admin_support_broadcast_send(text,uuid,uuid[],text,text[]),
 public.admin_support_broadcast_list(text),public.admin_support_broadcast_detail(text,uuid),
 public.admin_support_broadcast_photos(text,uuid) from public, anon, authenticated;
grant execute on function public.admin_support_broadcast_audience(text,text,text,integer,integer,integer),
 public.admin_support_broadcast_send(text,uuid,uuid[],text,text[]),
 public.admin_support_broadcast_list(text),public.admin_support_broadcast_detail(text,uuid),
 public.admin_support_broadcast_photos(text,uuid) to anon;

alter table admin_panel.push_deliveries drop constraint push_deliveries_kind_check,
  add constraint push_deliveries_kind_check check (kind in ('question','answer','broadcast'));
create function admin_panel.push_for_support_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform admin_panel.enqueue_eventus_push(new.user_id,'broadcast',new.href);
  return new;
end $$;
revoke execute on function admin_panel.push_for_support_broadcast() from public, anon, authenticated;
create trigger push_for_support_broadcast after insert on public.notifications
  for each row when (new.kind='message' and new.href like '/support/chat?reply=%')
  execute function admin_panel.push_for_support_broadcast();
