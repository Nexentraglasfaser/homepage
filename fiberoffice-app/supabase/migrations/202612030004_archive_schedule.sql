begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
alter table private.photo_archive_target add column credential uuid,add column issued_at timestamptz,add column ticket_hash bytea;
create function public.ops_archive_claim(p_ticket text) returns jsonb language plpgsql security definer set search_path='' as $$
declare target private.photo_archive_target; account jsonb;
begin
 if length(p_ticket)<>64 then return null; end if;
 update private.photo_archive_target set ticket_hash=null where ticket_hash=extensions.digest(p_ticket,'sha256')
 and issued_at>now()-interval '4 minutes' returning * into target;
 if not found then return null; end if;
 select jsonb_build_object('email',u.email,'password',s.decrypted_secret) into strict account
 from auth.users u join vault.decrypted_secrets s on s.id=target.credential where u.id=target.worker;
 return account;
end $$;
revoke all on function public.ops_archive_claim(text) from public,anon,authenticated;
grant execute on function public.ops_archive_claim(text) to service_role;
create function private.dispatch_photo_archives() returns void language plpgsql security definer set search_path='' as $$
declare t private.photo_archive_target; ticket text;
begin
 for t in select * from private.photo_archive_target where worker is not null and credential is not null
 and (issued_at is null or issued_at < now()-interval '4 minutes') for update skip locked loop
  if t.last_run>now()-interval '1 hour' and not exists(select from private.photo_archive a where a.tenant=t.tenant and
   (a.restore_path is not null or t.token_secret is not null and a.verified_at is null or
    a.verified_at is not null and exists(select from private.ops_removed_photos d join storage.objects o
    on o.name=d.path and o.bucket_id='operations-files' where d.path=a.current_path or exists(select from private.archive_retired_path rp where rp.file_id=a.file_id and rp.path=d.path))))
  then continue; end if;
  ticket:=encode(extensions.gen_random_bytes(32),'hex');
  update private.photo_archive_target set ticket_hash=extensions.digest(ticket,'sha256'),issued_at=now() where tenant=t.tenant;
  perform net.http_post(url:='https://ojaeoqvbprucyywcmsep.supabase.co/functions/v1/photo-archive',body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=140000);
 end loop;
end $$;
revoke all on function private.dispatch_photo_archives() from public,anon,authenticated;
commit;
