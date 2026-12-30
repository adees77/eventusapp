-- The vendor's assistant language is a presentation preference in Auth metadata.
alter table admin_panel.push_deliveries
  add column body text check (char_length(body) <= 280);

create or replace function public.eventus_push_claim(p_secret text, p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job admin_panel.push_deliveries;
  assistant_locale text;
begin
  if not coalesce(public._panel_secret_ok(p_secret), false) then return null; end if;
  delete from admin_panel.push_deliveries where token=p_token and created_at > now() - interval '15 minutes'
    returning * into job;
  if not found or not exists(select 1 from public.profiles where id=job.user_id and not blocked) then return null; end if;
  if job.kind = 'question' then
    select raw_user_meta_data->>'eventus_assistant_locale' into assistant_locale
      from auth.users where id=job.user_id;
  end if;

  return jsonb_build_object('kind',job.kind,'href',job.href,'userId',job.user_id,'body',job.body,
    'subscriptions',coalesce((select jsonb_agg(jsonb_build_object('endpoint',endpoint,
      'locale',case when assistant_locale in ('ru','en','ky','uz') then assistant_locale else locale end,
      'keys',jsonb_build_object('p256dh',p256dh,'auth',auth_key)))
      from admin_panel.push_subscriptions where user_id=job.user_id),'[]'));
end $$;
