begin;
-- Only registered photos. The owner-only RPC remains responsible for cancelling uploads.
create function public.ops_remove_registered_photo(p_tenant uuid,p_record text,p_file uuid,p_capture uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 m public.ops_members;
 target text;
 a private.photo_archive;
begin
 m:=private.ops_member();
 if m.user_id is null or m.tenant_id is distinct from p_tenant
    or m.role is null or m.role not in ('admin','installer')
    or private.ops_write(p_tenant,p_record) is not true
    or private.ops_area('photos') is not true then
  raise exception 'Keine Löschberechtigung' using errcode='42501';
 end if;
 if p_capture is null or p_file is null or p_record is null then raise exception 'Ungültige Fotozuordnung'; end if;
 target:=p_tenant::text||'/'||p_record||'/'||p_capture::text;
 perform pg_advisory_xact_lock(hashtextextended(target,312));
 -- A restore keeps its file ID but gets a fresh storage path. Never follow it.
 select ar.* into a from private.photo_archive ar
 join public.ops_records r on r.tenant_id=ar.tenant and r.id=ar.record_id
 join public.ops_projects pr on pr.id=ar.project and pr.tenant_id=r.tenant_id and pr.name=r.project
 where ar.file_id=p_file and ar.tenant=p_tenant and ar.record_id=p_record
   and ar.mime like 'image/%' for update of ar;
 if not found then raise exception 'Fotozuordnung nicht bestätigt'; end if;
 if exists(select from private.ops_removed_photos d where d.path=target) and
    (a.current_path=target or exists(select from private.archive_retired_path h where h.path=target and h.file_id=p_file))
    and not exists(select from public.ops_files where path=target) then return true; end if;
 if a.current_path is distinct from target or a.restore_path is not null then
  raise exception 'Fotozuordnung nicht bestätigt';
 end if;
 perform 1 from public.ops_files f join storage.objects o on o.bucket_id='operations-files' and o.name=f.path
 where f.id=p_file and f.tenant_id=p_tenant and f.record_id=p_record and f.path=target
   and f.mime=a.mime and o.metadata->>'mimetype' like 'image/%' for update of f;
 if not found then raise exception 'Fotozuordnung nicht bestätigt'; end if;
 insert into private.ops_removed_photos(path,actor) values(target,m.user_id);
 delete from public.ops_files where id=p_file and tenant_id=p_tenant and record_id=p_record and path=target;
 if not found then raise exception 'Löschung nicht bestätigt'; end if;
 insert into public.ops_audits(tenant_id,record_id,actor_id,actor,after_data)
 values(p_tenant,p_record,m.user_id,m.email,jsonb_build_object('action','Anschlussfoto gelöscht','fileId',p_file,'captureId',p_capture));
 -- Only the archive worker may collect retired bytes after verified backup.
 return true;
end $$;
revoke all on function public.ops_remove_registered_photo(uuid,text,uuid,uuid) from public,anon;
grant execute on function public.ops_remove_registered_photo(uuid,text,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
