begin;
alter table public.ops_files add column captured_at timestamptz, add column capture_id uuid;
create unique index ops_files_capture_unique on public.ops_files(tenant_id,capture_id) where capture_id is not null;
-- The existing unique object path is also the idempotency key.
create function public.ops_confirm_photo(p_owner uuid,p_record text,p_capture uuid,p_taken timestamptz,p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare m public.ops_members; obj storage.objects; f public.ops_files; object_path text;
begin
 m:=private.ops_member();
 if auth.uid() is distinct from p_owner or m.user_id is null or not coalesce(private.ops_write(m.tenant_id,p_record),false)
 then raise exception 'Keine Schreibfreigabe'; end if;
 if p_capture is null or p_taken is null or not isfinite(p_taken) or p_name is null or length(p_name) not between 1 and 240 then raise exception 'Ungültige Aufnahme'; end if;
 object_path:=m.tenant_id::text||'/'||p_record||'/'||p_capture::text;
 select * into strict obj from storage.objects where bucket_id='operations-files' and name=object_path and owner_id=p_owner::text;
 if coalesce(obj.metadata->>'mimetype','') not in ('image/jpeg','image/png','image/heic','image/heif') or coalesce((obj.metadata->>'size')::bigint,0) not between 1 and 52428800 then raise exception 'Ungültige Fotodatei'; end if;
 insert into public.ops_files(tenant_id,record_id,path,name,mime,size,captured_at,capture_id)
 values(m.tenant_id,p_record,object_path,p_name,obj.metadata->>'mimetype',(obj.metadata->>'size')::bigint,p_taken,p_capture)
 on conflict(path) do nothing returning * into f;
 if found then
  insert into public.ops_audits(tenant_id,record_id,actor_id,actor,after_data) values(m.tenant_id,p_record,m.user_id,m.email,jsonb_build_object('upload',p_name,'path',object_path));
 else
  select * into strict f from public.ops_files where tenant_id=m.tenant_id and record_id=p_record and path=object_path and capture_id=p_capture and captured_at=p_taken and name=p_name;
 end if;
 return f.id;
end $$;
revoke all on function public.ops_confirm_photo(uuid,text,uuid,timestamptz,text) from public,anon;
grant execute on function public.ops_confirm_photo(uuid,text,uuid,timestamptz,text) to authenticated;
update storage.buckets set file_size_limit=52428800,allowed_mime_types=array['image/jpeg','image/png','image/heic','image/heif','application/pdf'] where id='operations-files' and not public;
commit;
