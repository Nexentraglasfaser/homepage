begin;
alter table public.ops_project_files drop constraint ops_project_files_installer_folder_check;
alter table public.ops_project_files add constraint ops_project_files_installer_folder_check check(installer_folder in ('plans','locations','routes','other','logistics'));
create function public.ops_find_plan_rows(p_project uuid,p_query text,p_page integer default 0)
 returns table(source_file uuid,source_label text,source_version text,plan_address text,plan jsonb)
 language sql stable security definer set search_path='' as $$
 select s.source_file,s.source_label,s.source_version,s.plan_address,s.plan
 from private.ops_splice_rows s join public.ops_project_files f
 on f.project_id=s.project_id and f.id=s.source_file and f.installer_folder='plans'
 where s.project_id=p_project and private.ops_project_file_access(p_project,false)
 and char_length(btrim(p_query)) between 2 and 120 and p_page between 0 and 1000
 and (strpos(lower(coalesce(s.plan_address,'')),lower(btrim(p_query)))>0
 or strpos(lower(s.source_label),lower(btrim(p_query)))>0)
 order by s.source_label,s.source_file,s.row_key limit 25 offset 25*least(1000,greatest(0,p_page))
$$;
revoke all on function public.ops_find_plan_rows(uuid,text,integer) from public,anon;
grant execute on function public.ops_find_plan_rows(uuid,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
