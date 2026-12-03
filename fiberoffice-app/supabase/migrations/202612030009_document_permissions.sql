begin;
alter table public.ops_members add column area_documents boolean not null default false,
 add column area_photos boolean not null default false,add column area_project_files boolean not null default false;
-- Preserve existing access inside each membership's prior project scope.
update public.ops_members set area_documents=true,area_photos=true,area_project_files=true where not disabled;
create function private.ops_area(kind text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.ops_member() m where m.user_id is not null and (m.role='admin' or
 case kind when 'documents' then m.area_documents when 'photos' then m.area_photos when 'projectFiles' then m.area_project_files else false end))
$$;
revoke all on function private.ops_area(text) from public,anon;
grant execute on function private.ops_area(text) to authenticated;
create function public.ops_set_area(p_email text,p_area text,p_allowed boolean) returns void language plpgsql security definer set search_path='' as $$
declare m public.ops_members; target public.ops_members;
begin
 m:=private.ops_member();
 if m.role is distinct from 'admin' or p_allowed is null or p_area is null or p_area not in ('photos','documents','projectFiles') then raise exception 'Unzulässige Freigabe'; end if;
 select * into strict target from public.ops_members where tenant_id=m.tenant_id and email=lower(btrim(p_email)) and role<>'admin' for update;
 update public.ops_members set area_documents=case when p_area='documents' then p_allowed else area_documents end,
 area_photos=case when p_area='photos' then p_allowed else area_photos end,
 area_project_files=case when p_area='projectFiles' then p_allowed else area_project_files end where user_id=target.user_id;
 insert into public.ops_audits(tenant_id,actor_id,actor,after_data) values(m.tenant_id,m.user_id,m.email,jsonb_build_object('action','Bereichsrecht geändert','user',target.email,'area',p_area,'allowed',p_allowed));
end $$;
revoke all on function public.ops_set_area(text,text,boolean) from public,anon;
grant execute on function public.ops_set_area(text,text,boolean) to authenticated;
create or replace function public.ops_me() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.ops_members;begin m:=private.ops_member();if m.user_id is null then raise exception 'Zugang gesperrt oder Anmeldung abgelaufen. Bitte erneut anmelden.';end if;
return jsonb_build_object('email',m.email,'role',m.role,'canEdit',m.role in ('admin','planner'),'canEditStatus',m.role='admin' or (m.role<>'planner' and m.can_edit_status),'areas',jsonb_build_object('photos',m.role='admin' or m.area_photos,'documents',m.role='admin' or m.area_documents,'projectFiles',m.role='admin' or m.area_project_files),'members',case when m.role='admin' then
(select coalesce(jsonb_agg(jsonb_build_object('email',x.email,'displayName',x.display_name,'role',x.role,'disabled',x.disabled,'canEditStatus',x.can_edit_status,'areas',jsonb_build_object('photos',x.role='admin' or x.area_photos,'documents',x.role='admin' or x.area_documents,'projectFiles',x.role='admin' or x.area_project_files),'projectIds',coalesce((select jsonb_agg(pm.project_id order by pm.project_id) from public.ops_project_members pm where pm.user_id=x.user_id),'[]')) order by x.email),'[]') from public.ops_members x where x.tenant_id=m.tenant_id) else '[]'::jsonb end);end $$;


create policy file_area_read on public.ops_files as restrictive for select to authenticated using
 (case when mime like 'image/%' then (select private.ops_area('photos')) else (select private.ops_area('documents')) end);
create policy project_area_read on public.ops_project_files as restrictive for select to authenticated using ((select private.ops_area('projectFiles')));
create policy object_area_read on storage.objects as restrictive for select to authenticated using
 (case bucket_id when 'operations-files' then
 ((case when metadata->>'mimetype' like 'image/%' then (select private.ops_area('photos')) else (select private.ops_area('documents')) end) or private.archive_access(name,'read'))
 when 'project-files' then (select private.ops_area('projectFiles')) else true end);
create policy project_area_upload on storage.objects as restrictive for insert to authenticated with check
 (bucket_id<>'project-files' or (select private.ops_area('projectFiles')));
create function private.ops_true_orphan(p text) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from public.ops_files where path=p)
$$;
revoke all on function private.ops_true_orphan(text) from public,anon;
grant execute on function private.ops_true_orphan(text) to authenticated;
create policy protect_registered_files on storage.objects as restrictive for delete to authenticated
 using (bucket_id<>'operations-files' or private.ops_true_orphan(name));
create or replace function private.ops_project_file_access(p uuid,w boolean) returns boolean language sql stable security definer set search_path='' as $$
select private.ops_area('projectFiles') and exists(select 1 from public.ops_projects x where x.id=p and private.ops_project_access(x.tenant_id,x.id) and ((private.ops_member()).role in ('admin','gu') or (not w and (private.ops_member()).role in ('planner','installer','viewer')) or (not w and exists(select 1 from public.ops_records r where r.tenant_id=x.tenant_id and r.project=x.name and r.assigned_user_id=auth.uid()))))
$$;
create or replace function public.ops_splice_plan(p_record text) returns table(plan jsonb,source_label text,source_version text)
language sql stable security definer set search_path='' as $$
 select s.plan,s.source_label,s.source_version from private.ops_member() m join public.ops_records r on r.tenant_id=m.tenant_id and r.id=p_record
 join private.ops_splice_bindings b on b.tenant_id=r.tenant_id and b.record_id=r.id and b.identity=private.splice_identity(r)
 join public.ops_projects p on p.tenant_id=r.tenant_id and p.name=r.project and b.project_id=p.id
 join private.ops_splice_rows s using(project_id,source_file,row_key)
 join public.ops_project_files f on f.id=s.source_file and f.project_id=p.id and f.installer_folder='plans'
 where private.ops_area('projectFiles') and private.ops_read(r.tenant_id,r.id) and private.ops_project_access(r.tenant_id,p.id) order by s.source_label,s.row_key
$$;
notify pgrst,'reload schema';
commit;
