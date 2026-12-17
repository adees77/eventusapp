-- What the vendor told their own AI assistant (Q&A), and the questions clients asked in the vendor's chat that
-- the vendor card could not answer (a = '' until the vendor answers). The client-facing assistant reads the answers.
alter table public.vendors add column if not exists ai_knowledge jsonb not null default '[]'::jsonb;
alter table public.vendors drop constraint if exists vendors_ai_knowledge_array;
alter table public.vendors add constraint vendors_ai_knowledge_array check (jsonb_typeof(ai_knowledge) = 'array' and jsonb_array_length(ai_knowledge) <= 80);

-- the server (api/vendor-chat) notes a client's question it could not answer; the vendor's assistant asks the vendor
create or replace function public.assistant_note_question(p_secret text, p_conversation uuid, p_question text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_vendor uuid;
  q text := left(btrim(coalesce(p_question, '')), 300);
begin
  if not public._panel_secret_ok(p_secret) or length(q) < 3 then return false; end if;
  select vendor_id into v_vendor from public.conversations where id = p_conversation;
  if v_vendor is null then return false; end if;
  update public.vendors set ai_knowledge = (
      select coalesce(jsonb_agg(e), '[]'::jsonb) from (
        select e from jsonb_array_elements(ai_knowledge) e
        union all
        select jsonb_build_object('id', gen_random_uuid()::text, 'q', q, 'a', '', 'at', now(), 'source', 'client')
        where not exists (select 1 from jsonb_array_elements(ai_knowledge) x where lower(x->>'q') = lower(q))
      ) t
    )
  where id = v_vendor and jsonb_array_length(ai_knowledge) < 80;
  return true;
end $$;
revoke execute on function public.assistant_note_question(text, uuid, text) from public, authenticated;
grant execute on function public.assistant_note_question(text, uuid, text) to anon;
