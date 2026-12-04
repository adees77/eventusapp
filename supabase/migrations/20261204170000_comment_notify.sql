-- A new comment under a post tells the vendor (as the review trigger does for reviews)
create or replace function public.on_post_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select v.owner_id into owner from public.posts p join public.vendors v on v.id = p.vendor_id where p.id = new.post_id;
  if owner is not null and owner is distinct from new.user_id then
    perform public._notify(owner, 'review', left(new.author, 80) || ' оставил комментарий', left(new.author, 80) || ' left a comment', '/vendors?post=' || new.post_id);
  end if;
  return new;
end $$;

drop trigger if exists on_post_comment on public.post_comments;
create trigger on_post_comment after insert on public.post_comments for each row execute function public.on_post_comment();

revoke execute on function public.on_post_comment() from public, anon, authenticated;
