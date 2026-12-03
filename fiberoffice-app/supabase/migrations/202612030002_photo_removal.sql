begin;
-- Retain only the deletion marker, so old offline clients cannot recreate the attachment.
create table private.ops_removed_photos(
 path text primary key, actor uuid not null, removed_at timestamptz not null default now()
);
revoke all on private.ops_removed_photos from public,anon,authenticated;
create function private.ops_photo_available(p text) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from private.ops_removed_photos where path=p)
$$;
create function private.ops_photo_uploadable(p text) returns boolean language plpgsql volatile security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p,312));
 return not exists(select from private.ops_removed_photos where path=p);
end $$;
revoke all on function private.ops_photo_available(text),private.ops_photo_uploadable(text) from public,anon;
grant execute on function private.ops_photo_available(text),private.ops_photo_uploadable(text) to authenticated;
create policy ops_no_deleted_upload on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'operations-files' or private.ops_photo_uploadable(name));
create policy ops_no_deleted_read on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'operations-files' or owner_id=auth.uid()::text or private.ops_photo_available(name));
create function private.ops_check_photo_registration() returns trigger language plpgsql set search_path='' as $$
begin
 if not private.ops_photo_uploadable(new.path) then raise exception 'Foto bereits gelöscht'; end if;
 return new;
end $$;
create trigger ops_check_photo_registration before insert on public.ops_files for each row execute function private.ops_check_photo_registration();
create function public.ops_remove_photo(p_record text,p_capture uuid) returns void language plpgsql security definer set search_path='' as $$
declare m public.ops_members; target text; f public.ops_files; obj storage.objects; prior uuid;
begin
 m:=private.ops_member();
 if m.role is null or m.role not in ('installer','admin') or not coalesce(private.ops_write(m.tenant_id,p_record),false) or p_capture is null then raise exception 'Keine Löschberechtigung'; end if;
 target:=m.tenant_id::text||'/'||p_record||'/'||p_capture::text;
 perform pg_advisory_xact_lock(hashtextextended(target,312));
 select actor into prior from private.ops_removed_photos where path=target;
 if prior=m.user_id then return; elsif prior is not null then raise exception 'Fremde Aufnahme'; end if;
 select * into obj from storage.objects where bucket_id='operations-files' and name=target;
 select * into f from public.ops_files where path=target;
 if (obj.id is not null and (obj.owner_id is distinct from m.user_id::text or coalesce(obj.metadata->>'mimetype','') not like 'image/%'))
 or (f.id is not null and (obj.id is null or f.record_id<>p_record or f.tenant_id<>m.tenant_id or f.mime not like 'image/%'))
 then raise exception 'Nur eigene Fotos können gelöscht werden'; end if;
 insert into private.ops_removed_photos(path,actor) values(target,m.user_id);
 delete from public.ops_files where path=target;
 insert into public.ops_audits(tenant_id,record_id,actor_id,actor,after_data) values(m.tenant_id,p_record,m.user_id,m.email,jsonb_build_object('action','Eigenes Foto gelöscht','captureId',p_capture));
end $$;
-- The regular Storage API deletes the bytes after the registration is retired.
-- It already enforces ownership, address write access and absence of an ops_files row.
create function public.ops_record_photos(p_record text) returns table(
 id uuid,path text,name text,mime text,captured_at timestamptz,created_at timestamptz,own boolean
) language sql stable security invoker set search_path='' as $$
 select f.id,f.path,f.name,f.mime,f.captured_at,f.created_at,
 coalesce(o.owner_id=auth.uid()::text,false)
 from public.ops_files f left join storage.objects o on o.bucket_id='operations-files' and o.name=f.path
 where f.record_id=p_record and f.mime like 'image/%' order by coalesce(f.captured_at,f.created_at),f.id
$$;
revoke all on function public.ops_remove_photo(text,uuid),public.ops_record_photos(text) from public,anon;
grant execute on function public.ops_remove_photo(text,uuid),public.ops_record_photos(text) to authenticated;
create function public.ops_photo_removed(p_record text,p_capture uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.ops_removed_photos d cross join private.ops_member() m
 where d.actor=m.user_id and d.path=m.tenant_id::text||'/'||p_record||'/'||p_capture::text
 and not exists(select from storage.objects o where o.bucket_id='operations-files' and o.name=d.path))
$$;
revoke all on function public.ops_photo_removed(text,uuid) from public,anon;
grant execute on function public.ops_photo_removed(text,uuid) to authenticated;
commit;
