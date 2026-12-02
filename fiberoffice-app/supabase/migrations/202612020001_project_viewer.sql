begin;
alter table public.ops_members drop constraint ops_members_role_check;
alter table public.ops_members add constraint ops_members_role_check
  check (role in ('admin','gu','nu','planner','installer','viewer'));
alter table public.ops_members add constraint ops_viewer_read_only
  check (role <> 'viewer' or not can_edit_status);

create or replace function private.ops_read(t uuid,r text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.ops_records c join public.ops_projects p on p.tenant_id=c.tenant_id and p.name=c.project cross join private.ops_member() m
 where c.tenant_id=t and c.id=r and m.tenant_id=t and private.ops_project_access(t,p.id) and (m.role in ('admin','gu','planner','installer','viewer') or c.assigned_user_id=m.user_id))
$$;
drop policy ops_projects_read on public.ops_projects;
create policy ops_projects_read on public.ops_projects for select to authenticated using(private.ops_project_access(tenant_id,id) and
 ((private.ops_member()).role in ('admin','gu','planner','installer','viewer') or exists(select 1 from public.ops_records r where r.tenant_id=ops_projects.tenant_id and r.project=ops_projects.name and r.assigned_user_id=auth.uid())));
drop policy ops_history_gu on public.ops_history;
create policy ops_history_gu on public.ops_history for select to authenticated using(private.ops_read(tenant_id,id) and (private.ops_member()).role in ('admin','gu','planner','installer','viewer'));

create or replace function private.ops_write(t uuid,r text) returns boolean language sql stable security definer set search_path='' as $$ select private.ops_read(t,r) and exists(select 1 from private.ops_member() m where m.role='admin' or (m.role in ('gu','nu','installer') and m.can_edit_status)) $$;
create or replace function private.ops_project_file_access(p uuid,w boolean) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.ops_projects x where x.id=p and private.ops_project_access(x.tenant_id,x.id) and ((private.ops_member()).role in ('admin','gu') or (not w and (private.ops_member()).role in ('planner','installer','viewer')) or (not w and exists(select 1 from public.ops_records r where r.tenant_id=x.tenant_id and r.project=x.name and r.assigned_user_id=auth.uid()))))
$$;
create or replace function public.ops_set_user_role(p_email text,p_role text) returns void language plpgsql security definer set search_path='' as $$
declare actor public.ops_members; target public.ops_members;
begin
actor:=private.ops_member();if actor.role is distinct from 'admin' then raise exception 'Nur die Administration darf Rollen ändern';end if;
if p_role is null or p_role not in ('gu','nu','planner','installer','viewer') then raise exception 'Ungültige Rolle';end if;
select * into target from public.ops_members where tenant_id=actor.tenant_id and email=lower(btrim(p_email)) and role<>'admin' for update;
if not found then raise exception 'Zugang nicht verfügbar';end if;
if target.role=p_role then return;end if;
update public.ops_members set role=p_role,can_edit_status=false where user_id=target.user_id;
insert into public.ops_audits(tenant_id,actor_id,actor,before_data,after_data) values(actor.tenant_id,actor.user_id,actor.email,jsonb_build_object('email',target.email,'role',target.role,'canEditStatus',target.can_edit_status),jsonb_build_object('action','Benutzerrolle geändert','email',target.email,'role',p_role,'canEditStatus',false));
end $$;
revoke all on function public.ops_set_user_role(text,text) from public;
grant execute on function public.ops_set_user_role(text,text) to authenticated;
notify pgrst,'reload schema';
commit;
