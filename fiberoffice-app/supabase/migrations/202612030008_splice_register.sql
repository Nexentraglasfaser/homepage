begin;
create table private.ops_splice_rows (
 project_id uuid not null references public.ops_projects, source_file uuid not null references public.ops_project_files,
 row_key text not null, source_label text not null, source_version text not null, plan_address text,
 plan jsonb not null check(jsonb_typeof(plan)='object'), original_fields jsonb not null,
 primary key(project_id,source_file,row_key)
);
create table private.ops_splice_bindings (
 project_id uuid not null, source_file uuid not null,row_key text not null,
 tenant_id uuid not null,record_id text not null,identity jsonb not null, evidence text not null check(length(btrim(evidence))>0),
 primary key(project_id,source_file,row_key),
 foreign key(project_id,source_file,row_key) references private.ops_splice_rows,
 foreign key(tenant_id,record_id) references public.ops_records
);
create index ops_splice_record on private.ops_splice_bindings(tenant_id,record_id);
revoke all on private.ops_splice_rows,private.ops_splice_bindings from public,anon,authenticated;
create function private.splice_identity(r public.ops_records) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_array(r.project,r.payload->>'reference',r.payload->>'street',r.payload->>'number',r.payload->>'postcode',r.payload->>'city',r.payload->>'district')
$$;
revoke all on function private.splice_identity(public.ops_records) from public,anon,authenticated;
create function public.ops_splice_plan(p_record text) returns table(plan jsonb,source_label text,source_version text)
language sql stable security definer set search_path='' as $$
 select s.plan,s.source_label,s.source_version from private.ops_member() m join public.ops_records r on r.tenant_id=m.tenant_id and r.id=p_record
 join private.ops_splice_bindings b on b.tenant_id=r.tenant_id and b.record_id=r.id and b.identity=private.splice_identity(r)
 join public.ops_projects p on p.tenant_id=r.tenant_id and p.name=r.project and b.project_id=p.id
 join private.ops_splice_rows s using(project_id,source_file,row_key)
 join public.ops_project_files f on f.id=s.source_file and f.project_id=p.id and f.installer_folder='plans'
 where private.ops_read(r.tenant_id,r.id) and private.ops_project_access(r.tenant_id,p.id) order by s.source_label,s.row_key
$$;
revoke all on function public.ops_splice_plan(text) from public,anon;
grant execute on function public.ops_splice_plan(text) to authenticated;
notify pgrst,'reload schema';
commit;
