begin;
create or replace function public.ops_photo_removed(p_record text,p_capture uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.ops_removed_photos d cross join private.ops_member() m
 where d.actor=m.user_id and d.path=m.tenant_id::text||'/'||p_record||'/'||p_capture::text
 and not exists(select from public.ops_files where path=d.path)
 and (exists(select from private.photo_archive a where a.current_path=d.path)
 or exists(select from private.archive_retired_path rp where rp.path=d.path)
 or not exists(select from storage.objects o where o.bucket_id='operations-files' and o.name=d.path)))
$$;
commit;
