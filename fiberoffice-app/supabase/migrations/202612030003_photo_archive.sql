begin;
create table private.photo_archive_target (
 tenant uuid primary key references public.tenants(id), worker uuid unique references auth.users(id),
 drive text, root_item text, client_id uuid, token_secret uuid, last_run timestamptz, last_error text
);
create table private.photo_archive (
 file_id uuid primary key, tenant uuid not null references private.photo_archive_target,
 project uuid not null, record_id text not null, original_path text not null unique,
 current_path text not null unique, original_owner text, filename text not null, mime text not null,
 bytes bigint not null, created_at timestamptz not null, captured_at timestamptz, capture_id uuid,
 sha256 text, item text, manifest text, verified_at timestamptz, restore_path text unique,
 restore_actor uuid, last_attempt timestamptz, last_error text
);
create table private.archive_retired_path(path text primary key, file_id uuid not null references private.photo_archive);
revoke all on private.archive_retired_path,private.photo_archive,private.photo_archive_target from public,anon,authenticated;

create function private.archive_register(f public.ops_files) returns void language plpgsql security definer set search_path='' as $$
declare project_key uuid;
begin
 if f.mime not like 'image/%' or not exists(select from private.photo_archive_target where tenant=f.tenant_id) then return; end if;
 select p.id into strict project_key from public.ops_projects p join public.ops_records r on r.tenant_id=p.tenant_id and r.project=p.name
 where r.tenant_id=f.tenant_id and r.id=f.record_id;
 insert into private.photo_archive(file_id,tenant,project,record_id,original_path,current_path,original_owner,filename,mime,bytes,created_at,captured_at,capture_id)
 values(f.id,f.tenant_id,project_key,f.record_id,f.path,f.path,(select o.owner_id from storage.objects o where bucket_id='operations-files' and name=f.path),f.name,f.mime,f.size,f.created_at,f.captured_at,f.capture_id)
 on conflict(file_id) do nothing;
end $$;
create function private.archive_inserted() returns trigger language plpgsql security definer set search_path='' as $$
begin perform private.archive_register(new); return new; end $$;
create trigger archive_inserted after insert on public.ops_files for each row execute function private.archive_inserted();

-- Capture a cancellation between successful Storage upload and PWA registration.
create function private.archive_cancelled() returns trigger language plpgsql security definer set search_path='' as $$
declare f public.ops_files; obj storage.objects; parts text[];
begin
 if exists(select from private.photo_archive where current_path=new.path) then return new; end if;
 parts:=string_to_array(new.path,'/');
 select t.tenant into f.tenant_id from private.photo_archive_target t where t.tenant::text=parts[1];
 if f.tenant_id is null or array_length(parts,1)<>3 then return new; end if;
 select * into obj from storage.objects where bucket_id='operations-files' and name=new.path and metadata->>'mimetype' like 'image/%';
 if obj.id is null then return new; end if;
 f.id:=gen_random_uuid(); f.record_id:=parts[2]; f.path:=new.path; f.mime:=obj.metadata->>'mimetype';
 f.name:=parts[3]||'.'||split_part(f.mime,'/',2); f.capture_id:=parts[3]::uuid;
 f.size:=(obj.metadata->>'size')::bigint; f.created_at:=obj.created_at;
 perform private.archive_register(f); return new;
end $$;
create trigger archive_cancelled after insert on private.ops_removed_photos for each row execute function private.archive_cancelled();

create function private.archive_access(p text,action text) returns boolean language sql stable security definer set search_path='' as $$
 select exists (select from private.photo_archive a join private.photo_archive_target t on t.tenant=a.tenant
 where t.worker=auth.uid() and case action when 'read' then (p in (a.current_path,a.restore_path) or a.verified_at is not null and exists(select from private.archive_retired_path d where d.file_id=a.file_id and d.path=p))
 when 'insert' then p=a.restore_path
 when 'clean' then (p=a.current_path or exists(select from private.archive_retired_path d where d.path=p and d.file_id=a.file_id)) and a.verified_at is not null and exists(select from private.ops_removed_photos d where d.path=p) and not exists(select from public.ops_files f where f.path=p)
 else false end)
$$;
create function private.archive_deletable(p text, media text) returns boolean language sql stable security definer set search_path='' as $$
 select case when exists(select from private.archive_retired_path where path=p) then
 exists(select from private.archive_retired_path d join private.photo_archive a using(file_id) where d.path=p and a.verified_at is not null)
 when exists(select from private.photo_archive where current_path=p or restore_path=p) then
 exists(select from private.photo_archive where current_path=p and verified_at is not null and restore_path is null)
 else coalesce(media,'') not like 'image/%' or not exists(select from private.photo_archive_target where tenant::text=split_part(p,'/',1)) end
$$;
create policy archive_preserve on storage.objects as restrictive for delete to authenticated
 using(bucket_id<>'operations-files' or private.archive_deletable(name,metadata->>'mimetype'));
drop policy ops_no_deleted_read on storage.objects;
create policy ops_no_deleted_read on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'operations-files' or owner_id=auth.uid()::text or private.ops_photo_available(name) or private.archive_access(name,'read'));
create policy archive_worker_read on storage.objects for select to authenticated using(bucket_id='operations-files' and private.archive_access(name,'read'));
create policy archive_worker_insert on storage.objects for insert to authenticated with check(bucket_id='operations-files' and owner_id=auth.uid()::text and private.archive_access(name,'insert'));
create policy archive_worker_clean on storage.objects for delete to authenticated using(bucket_id='operations-files' and private.archive_access(name,'clean'));

create function public.ops_archive_session() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('client',t.client_id,'drive',t.drive,'root',t.root_item,'refresh',s.decrypted_secret)
 from private.photo_archive_target t join vault.decrypted_secrets s on s.id=t.token_secret where t.worker=auth.uid()
$$;
create function public.ops_archive_token(p_old text,p_new text) returns void language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 select t.token_secret into strict sid from private.photo_archive_target t where t.worker=auth.uid() for update;
 if length(p_new)<10 or not exists(select from vault.decrypted_secrets where id=sid and decrypted_secret=p_old) then raise exception 'Tokenwechsel verworfen'; end if;
 perform vault.update_secret(sid,p_new);
end $$;
create function public.ops_archive_health(p_error text) returns void language sql security definer set search_path='' as $$
 update private.photo_archive_target set last_run=now(),last_error=left(p_error,100) where worker=auth.uid()
$$;
create function public.ops_archive_jobs() returns setof jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(a)-'original_owner'-'restore_actor' || jsonb_build_object('job',case when a.restore_path is not null then 'restore' when a.verified_at is null then 'backup' else 'clean' end)
 from private.photo_archive a join private.photo_archive_target t on t.tenant=a.tenant
 where t.worker=auth.uid() and (a.restore_path is not null or a.verified_at is null or private.archive_access(a.current_path,'clean') and exists(select from storage.objects where bucket_id='operations-files' and name=a.current_path))
 and (a.restore_path is not null or a.verified_at is not null or t.token_secret is not null)
 union all select jsonb_build_object('file_id',a.file_id,'current_path',d.path,'job','clean') from private.archive_retired_path d
 join private.photo_archive a using(file_id) join private.photo_archive_target t on t.tenant=a.tenant
 where t.worker=auth.uid() and private.archive_access(d.path,'clean') and exists(select from storage.objects where bucket_id='operations-files' and name=d.path)
$$;
create function public.ops_archive_result(p_id uuid,p_path text,p_digest text,p_item text,p_manifest text,p_error text)
returns void language plpgsql security definer set search_path='' as $$
declare a private.photo_archive; obj storage.objects;
begin
 select a1.* into strict a from private.photo_archive a1 join private.photo_archive_target t on t.tenant=a1.tenant
 where t.worker=auth.uid() and a1.file_id=p_id for update of a1;
 if p_path is distinct from coalesce(a.restore_path,a.current_path) then raise exception 'Vorgang veraltet'; end if;
 if p_error is not null then update private.photo_archive set last_attempt=now(),last_error=left(p_error,100) where file_id=p_id; return; end if;
 if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or ((a.restore_path is null or a.verified_at is not null) and (coalesce(p_item,'')='' or coalesce(p_manifest,'')='')) then raise exception 'Prüfnachweis fehlt'; end if;
 if a.restore_path is null then
  if a.verified_at is not null and (a.sha256,a.item,a.manifest) is distinct from (p_digest,p_item,p_manifest) then raise exception 'Abweichender Archivnachweis'; end if;
  update private.photo_archive set sha256=p_digest,item=p_item,manifest=p_manifest,verified_at=coalesce(verified_at,now()),last_attempt=now(),last_error=null where file_id=p_id;
 else
  if a.verified_at is not null and (a.sha256,a.item,a.manifest) is distinct from (p_digest,p_item,p_manifest) then raise exception 'Archivnachweis stimmt nicht'; end if;
  perform 1 from public.ops_records r join public.ops_projects p on p.tenant_id=r.tenant_id and p.name=r.project
    where r.tenant_id=a.tenant and r.id=a.record_id and p.id=a.project for share of r,p;
  if not found then raise exception 'Projektzuordnung geändert'; end if;
  select * into strict obj from storage.objects where bucket_id='operations-files' and name=a.restore_path and owner_id=auth.uid()::text;
  if (obj.metadata->>'mimetype') is distinct from a.mime or (obj.metadata->>'size')::bigint is distinct from a.bytes then raise exception 'Originaldaten stimmen nicht'; end if;
  insert into public.ops_files(id,tenant_id,record_id,path,name,mime,size,created_at,captured_at,capture_id)
  values(a.file_id,a.tenant,a.record_id,a.restore_path,a.filename,a.mime,a.bytes,a.created_at,a.captured_at,a.capture_id);
  insert into public.ops_audits(tenant_id,record_id,actor_id,actor,after_data) values(a.tenant,a.record_id,a.restore_actor,'Fotosicherung',jsonb_build_object('action','Originalfoto wiederhergestellt','fileId',a.file_id));
  insert into private.archive_retired_path(path,file_id) values(a.current_path,a.file_id) on conflict do nothing;
  update private.photo_archive set current_path=a.restore_path,restore_path=null,restore_actor=null,last_error=null,last_attempt=now() where file_id=p_id;
 end if;
end $$;
create function public.ops_archive_restore(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare a private.photo_archive; m public.ops_members;
begin
 m:=private.ops_member();
 if m.role is distinct from 'admin' then raise exception 'Nur Administration'; end if;
 select * into strict a from private.photo_archive where tenant=m.tenant_id and file_id=p_id for update;
 if not exists(select from private.ops_removed_photos where path=a.current_path) or exists(select from public.ops_files where id=p_id) then raise exception 'Keine gelöschte gesicherte Aufnahme'; end if;
 -- Old removal markers remain valid even after the registration receives a fresh object path.
 if a.verified_at is null and not exists(select from storage.objects where bucket_id='operations-files' and name=a.current_path) then raise exception 'Keine abrufbare Quelle'; end if;
 update private.photo_archive set restore_path=coalesce(restore_path,tenant::text||'/'||record_id||'/'||gen_random_uuid()::text),restore_actor=m.user_id where file_id=p_id;
end $$;
create function public.ops_archive_status() returns setof jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('fileId',a.file_id,'recordId',a.record_id,'project',p.name,'address',concat_ws(' ',r.payload->>'street',r.payload->>'number'),
 'name',a.filename,'taken',coalesce(a.captured_at,a.created_at),'verified',a.verified_at,'error',coalesce(a.last_error,t.last_error),
 'removed',exists(select from private.ops_removed_photos d where d.path=a.current_path),'restoring',a.restore_path is not null,
 'lastRun',t.last_run,'connected',t.token_secret is not null)
 from private.photo_archive a join private.photo_archive_target t on t.tenant=a.tenant join private.ops_member() m on m.tenant_id=a.tenant and m.role='admin'
 join public.ops_records r on r.tenant_id=a.tenant and r.id=a.record_id join public.ops_projects p on p.id=a.project and p.tenant_id=a.tenant order by a.created_at desc
$$;
revoke all on function private.archive_register(public.ops_files),private.archive_inserted(),private.archive_cancelled(),private.archive_access(text,text),private.archive_deletable(text,text) from public,anon,authenticated;
grant execute on function private.archive_access(text,text),private.archive_deletable(text,text) to authenticated;
revoke all on function public.ops_archive_session(),public.ops_archive_token(text,text),public.ops_archive_health(text),public.ops_archive_jobs(),public.ops_archive_result(uuid,text,text,text,text,text),public.ops_archive_restore(uuid),public.ops_archive_status() from public,anon;
grant execute on function public.ops_archive_session(),public.ops_archive_token(text,text),public.ops_archive_health(text),public.ops_archive_jobs(),public.ops_archive_result(uuid,text,text,text,text,text),public.ops_archive_restore(uuid),public.ops_archive_status() to authenticated;
create function private.archive_original_owner(p text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.photo_archive where current_path=p and original_path<>p and original_owner=auth.uid()::text)
$$;
revoke all on function private.archive_original_owner(text) from public,anon;
grant execute on function private.archive_original_owner(text) to authenticated;
create or replace function public.ops_remove_photo(p_record text,p_capture uuid) returns void language plpgsql security definer set search_path='' as $$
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
 if (obj.id is not null and ((obj.owner_id is distinct from m.user_id::text and not private.archive_original_owner(target)) or coalesce(obj.metadata->>'mimetype','') not like 'image/%'))
 or (f.id is not null and (obj.id is null or f.record_id<>p_record or f.tenant_id<>m.tenant_id or f.mime not like 'image/%'))
 then raise exception 'Nur eigene Fotos können gelöscht werden'; end if;
 insert into private.ops_removed_photos(path,actor) values(target,m.user_id);
 delete from public.ops_files where path=target;
 insert into public.ops_audits(tenant_id,record_id,actor_id,actor,after_data) values(m.tenant_id,p_record,m.user_id,m.email,jsonb_build_object('action','Eigenes Foto gelöscht','captureId',p_capture));
end $$;
-- The regular Storage API deletes the bytes after the registration is retired.
-- It already enforces ownership, address write access and absence of an ops_files row.
create or replace function public.ops_record_photos(p_record text) returns table(
 id uuid,path text,name text,mime text,captured_at timestamptz,created_at timestamptz,own boolean
) language sql stable security invoker set search_path='' as $$
 select f.id,f.path,f.name,f.mime,f.captured_at,f.created_at,
 (coalesce(o.owner_id=auth.uid()::text,false) or private.archive_original_owner(f.path))
 from public.ops_files f left join storage.objects o on o.bucket_id='operations-files' and o.name=f.path
 where f.record_id=p_record and f.mime like 'image/%' order by coalesce(f.captured_at,f.created_at),f.id
$$;

create or replace function public.ops_photo_removed(p_record text,p_capture uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.ops_removed_photos d cross join private.ops_member() m
 where d.actor=m.user_id and d.path=m.tenant_id::text||'/'||p_record||'/'||p_capture::text
 and not exists(select from public.ops_files where path=d.path)
 and (exists(select from private.photo_archive a where a.current_path=d.path)
 or not exists(select from storage.objects o where o.bucket_id='operations-files' and o.name=d.path)))
$$;
commit;
