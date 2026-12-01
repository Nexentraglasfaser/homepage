-- A small digest page per request keeps the existing statement timeout and RLS.
create or replace function public.ops_sync_page(p_collection text, p_after text default null)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  key_name text;
  key_type text;
  result jsonb;
begin
  if p_collection not in ('ops_records','ops_files','ops_sources','ops_audits','ops_history','ops_projects') or p_collection is null then
    raise exception 'Unbekannte Datenquelle';
  end if;
  key_name := case when p_collection='ops_sources' then 'tenant_id' else 'id' end;
  key_type := case when p_collection in ('ops_records','ops_history') then 'text' else 'uuid' end;
  execute format(
    'select jsonb_build_object(''digest'',md5(coalesce(string_agg(k::text || '':'' || revision,'','' order by k),'''')),
                               ''next'',case when count(*)=200 then max(k::text) end)
       from (select %1$I as k,xmin::text as revision from public.%2$I
             where ($1 is null or %1$I > $1::%3$s) order by %1$I limit 200) part',
    key_name,p_collection,key_type) into result using p_after;
  return result;
end $$;
revoke all on function public.ops_sync_page(text,text) from public, anon;
grant execute on function public.ops_sync_page(text,text) to authenticated;
create index if not exists ops_records_sync_key on public.ops_records(id);
create index if not exists ops_history_sync_key on public.ops_history(id);
