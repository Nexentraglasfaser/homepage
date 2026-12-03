begin;
alter table private.photo_archive_target add column publishable_key text;
create or replace function private.dispatch_photo_archives() returns void language plpgsql security definer set search_path='' as $$
declare t private.photo_archive_target; ticket text;
begin
 for t in select * from private.photo_archive_target where worker is not null and credential is not null and publishable_key is not null
 and (issued_at is null or issued_at < now()-interval '4 minutes') for update skip locked loop
  if t.last_run>now()-interval '1 hour' and not exists(select from private.photo_archive a where a.tenant=t.tenant and
   (a.restore_path is not null or t.token_secret is not null and a.verified_at is null or
    a.verified_at is not null and exists(select from private.ops_removed_photos d join storage.objects o
    on o.name=d.path and o.bucket_id='operations-files' where d.path=a.current_path or exists(select from private.archive_retired_path rp where rp.file_id=a.file_id and rp.path=d.path))))
  then continue; end if;
  ticket:=encode(extensions.gen_random_bytes(32),'hex');
  update private.photo_archive_target set ticket_hash=extensions.digest(ticket,'sha256'),issued_at=now() where tenant=t.tenant;
  perform net.http_post(url:='https://ojaeoqvbprucyywcmsep.supabase.co/functions/v1/photo-archive',headers:=jsonb_build_object('Content-Type','application/json','apikey',t.publishable_key,'Authorization','Bearer '||t.publishable_key),body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=140000);
 end loop;
end $$;
commit;
