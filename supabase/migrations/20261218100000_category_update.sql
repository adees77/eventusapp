-- Admin edits a category: name in every UI language (ru, en required; ky, uz optional) and its icon.
-- Adds the 'category_update' branch to admin_panel_act by patching the live definition, so the other branches stay exactly as they are.
do $mig$
declare
  def text := pg_get_functiondef('public.admin_panel_act(text,text,jsonb)'::regprocedure);
  branch text := $b$
  when 'category_update' then
    if v_cat_id = '' or not public.is_ltext(p->'name') then return false; end if;
    update public.categories set
      name = (select jsonb_object_agg(k, left(btrim(p->'name'->>k), 60))
                from unnest(array['ru', 'en', 'ky', 'uz']) as k
               where jsonb_typeof(p->'name'->k) = 'string' and btrim(p->'name'->>k) <> ''),
      icon = coalesce(nullif(left(btrim(p->>'icon'), 30), ''), icon)
    where id = v_cat_id and btrim(p->'name'->>'ru') <> '';
    if not found then return false; end if;

  when 'category_remove' then$b$;
begin
  if position('category_update' in def) > 0 then return; end if;
  def := replace(def, E'\n  when ''category_remove'' then', branch);
  if position('category_update' in def) = 0 then raise exception 'admin_panel_act: anchor not found'; end if;
  execute def;
end $mig$;

revoke execute on function public.admin_panel_act(text, text, jsonb) from public, authenticated;
grant execute on function public.admin_panel_act(text, text, jsonb) to anon;
