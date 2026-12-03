begin;
alter table public.ops_project_files add column installer_folder text check(installer_folder in ('plans','locations','routes','other'));
-- All project-level checks continue to apply. New files start without field release.
create policy installer_released_file on public.ops_project_files as restrictive for select to authenticated
 using ((private.ops_member()).role is distinct from 'installer' or installer_folder is not null);
create policy installer_released_object on storage.objects as restrictive for select to authenticated
 using (bucket_id<>'project-files' or (private.ops_member()).role is distinct from 'installer' or exists
  (select from public.ops_project_files f where f.path=storage.objects.name and f.installer_folder is not null and private.ops_project_file_access(f.project_id,false)));
create function public.ops_release_installer_document(p_id uuid,p_folder text) returns void language plpgsql security definer set search_path='' as $$
declare m public.ops_members; f public.ops_project_files;
begin
 m:=private.ops_member();
 if m.role is distinct from 'admin' then raise exception 'Nur Administration'; end if;
 select pf.* into strict f from public.ops_project_files pf join public.ops_projects p on p.id=pf.project_id
 where pf.id=p_id and p.tenant_id=m.tenant_id for update of pf;
 update public.ops_project_files set installer_folder=p_folder where id=f.id;
 insert into public.ops_audits(tenant_id,actor_id,actor,before_data,after_data)
 values(m.tenant_id,m.user_id,m.email,jsonb_build_object('folder',f.installer_folder),jsonb_build_object('action','Monteurunterlage freigegeben oder zurückgezogen','fileId',f.id,'folder',p_folder));
end $$;
revoke all on function public.ops_release_installer_document(uuid,text) from public,anon;
grant execute on function public.ops_release_installer_document(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
