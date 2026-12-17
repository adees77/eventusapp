-- Personal invitation links work only for the guest they were sent to: the first devices that open a
-- personal link (two, so a link opened in a messenger's browser and then in the phone's own still works)
-- are remembered as a hash of a random token kept on the device; another device sees a «personal
-- invitation» screen instead of the content and can ask the host, who may reset the guest's devices.
-- The common link (no guest) can be switched off: then only personal links open the invitation.

alter table public.invitations add column if not exists open_link boolean not null default true;
alter table public.invitation_guests add column if not exists devices text[] not null default '{}'
  check (cardinality(devices) <= 2);

drop function if exists public.public_invitation(uuid, uuid);
create or replace function public.public_invitation(p_id uuid, p_guest uuid default null, p_device text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path to ''
as $$
declare
  i public.invitations;
  g public.invitation_guests;
  h text := case when length(coalesce(p_device, '')) between 16 and 200
                 then encode(pg_catalog.sha256(convert_to(p_device, 'UTF8')), 'hex') end;
begin
  select * into i from public.invitations where id = p_id;
  if not found then return null; end if;
  -- the host sees their own invitation from any link
  if i.owner_id = auth.uid() then
    return to_jsonb(i) - 'owner_id' || jsonb_build_object('guest', null);
  end if;
  if p_guest is not null then
    select * into g from public.invitation_guests where id = p_guest and invitation_id = i.id;
  end if;
  if g.id is null then
    if not i.open_link then
      return jsonb_build_object('id', i.id, 'private', true, 'design', jsonb_build_object('theme', i.design->'theme'));
    end if;
    return to_jsonb(i) - 'owner_id' || jsonb_build_object('guest', null);
  end if;
  if h is not null and not (h = any(g.devices)) then
    if cardinality(g.devices) < 2 then
      update public.invitation_guests set devices = array_append(devices, h) where id = g.id;
    else
      -- a forwarded link: not this guest's device
      return jsonb_build_object('id', i.id, 'locked', true, 'design', jsonb_build_object('theme', i.design->'theme'));
    end if;
  end if;
  return to_jsonb(i) - 'owner_id' || jsonb_build_object('guest', jsonb_build_object('id', g.id, 'name', g.name));
end $$;

-- the host lets a guest open their link on a new phone
create or replace function public.reset_guest_devices(p_guest uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  update public.invitation_guests g set devices = '{}'
  where g.id = p_guest
    and exists (select 1 from public.invitations i where i.id = g.invitation_id and i.owner_id = auth.uid());
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

-- an answer through a personal link must come from that guest's device
create or replace function public.submit_rsvp(p_invitation uuid, p_name text, p_attending boolean, p_guests integer,
  p_note text default null, p_guest uuid default null, p_device text default null)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  r uuid;
  g public.invitation_guests;
  h text := case when length(coalesce(p_device, '')) between 16 and 200
                 then encode(pg_catalog.sha256(convert_to(p_device, 'UTF8')), 'hex') end;
  inv public.invitations;
begin
  select * into inv from public.invitations where id = p_invitation;
  if not found then raise exception 'invitation not found' using errcode = 'P0002'; end if;
  if btrim(coalesce(p_name, '')) = '' then raise exception 'name required' using errcode = '22023'; end if;
  select * into g from public.invitation_guests where id = p_guest and invitation_id = p_invitation;
  if g.id is null and not inv.open_link and inv.owner_id is distinct from auth.uid() then
    raise exception 'personal invitation' using errcode = '42501';
  end if;
  if g.id is not null and cardinality(g.devices) > 0 and (h is null or not (h = any(g.devices))) then
    raise exception 'personal invitation' using errcode = '42501';
  end if;
  -- one answer per invited guest: a new answer replaces the old one
  if g.id is not null then delete from public.invitation_rsvps where invitation_id = p_invitation and guest_id = g.id; end if;
  insert into public.invitation_rsvps (invitation_id, guest_id, name, attending, guests, note)
  values (p_invitation, g.id, left(btrim(p_name), 80), p_attending, least(greatest(coalesce(p_guests, 1), 0), 50),
          nullif(left(btrim(coalesce(p_note, '')), 500), ''))
  returning id into r;
  return r;
end $$;
drop function if exists public.submit_rsvp(uuid, text, boolean, integer, text, uuid);

-- answers now open the guest list on the invitations page
create or replace function public.on_rsvp()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform public._notify(
    (select owner_id from public.invitations where id = new.invitation_id), 'rsvp',
    new.name || case when new.attending then ' придёт' else ' не сможет прийти' end,
    new.name || case when new.attending then ' is coming' else ' can''t come' end,
    '/invitations?stats=' || new.invitation_id);
  return null;
end $$;
update public.notifications set href = regexp_replace(href, '^/invitations/([0-9a-f-]+)\?tab=stats$', '/invitations?stats=\1')
where href ~ '^/invitations/[0-9a-f-]+\?tab=stats$';

revoke execute on function public.public_invitation(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.submit_rsvp(uuid, text, boolean, integer, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.reset_guest_devices(uuid) from public, anon, authenticated;
grant execute on function public.public_invitation(uuid, uuid, text) to anon, authenticated;
grant execute on function public.submit_rsvp(uuid, text, boolean, integer, text, uuid, text) to anon, authenticated;
grant execute on function public.reset_guest_devices(uuid) to authenticated;
