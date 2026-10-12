begin;
-- Additive certificate storage. Existing community tables and records are preserved.
create table public.certificate_templates (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 1 and 100),
 html text not null check(length(html) between 1 and 2000000),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create table public.attendance_batches (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.events(id),
 template_id uuid not null references public.certificate_templates(id),
 webinar_title text not null,
 webinar_date timestamptz not null,
 filename text not null check(length(filename)<=200),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create table public.attendance_rows (
 id uuid primary key default gen_random_uuid(),
 batch_id uuid not null references public.attendance_batches(id),
 email text not null,
 display_name text not null,
 minutes numeric not null check(minutes>=0),
 joins integer not null check(joins>=1),
 learner_id uuid references public.profiles(id),
 learner_name text,
 status text not null check(status in ('matched','unmatched','missing_email','already_issued'))
);
create index attendance_rows_batch on public.attendance_rows(batch_id);
create table public.certificates (
 id uuid primary key default gen_random_uuid(),
 learner_id uuid not null references public.profiles(id),
 learner_name text not null,
 event_id uuid not null references public.events(id),
 webinar_title text not null,
 webinar_date timestamptz not null,
 template_id uuid not null references public.certificate_templates(id),
 attendance_row_id uuid not null references public.attendance_rows(id),
 issued_by uuid not null references public.profiles(id),
 issued_at timestamptz not null default now(),
 unique(event_id,learner_id)
);
create index certificates_learner on public.certificates(learner_id,issued_at desc);
alter table public.certificate_templates enable row level security;
alter table public.attendance_batches enable row level security;
alter table public.attendance_rows enable row level security;
alter table public.certificates enable row level security;
revoke all on public.certificate_templates,public.attendance_batches,public.attendance_rows,public.certificates from anon,authenticated;
grant select on public.certificate_templates,public.attendance_batches,public.attendance_rows,public.certificates to authenticated;
grant insert on public.certificate_templates to authenticated;
create policy templates_read on public.certificate_templates for select to authenticated using(public.is_admin() or (public.is_active() and exists(select 1 from public.certificates c where c.template_id=certificate_templates.id and c.learner_id=auth.uid())));
create policy templates_insert on public.certificate_templates for insert to authenticated with check(public.is_admin() and created_by=auth.uid());
create policy batches_read on public.attendance_batches for select to authenticated using(public.is_admin());
create policy attendance_read on public.attendance_rows for select to authenticated using(public.is_admin());
create policy certificates_read on public.certificates for select to authenticated using(public.is_active() and (learner_id=auth.uid() or public.is_admin()));

create function public.import_certificate_attendance(p_event uuid,p_template uuid,p_filename text,p_rows jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare b uuid; e public.events; r jsonb; u uuid; n text; addr text; st text;
begin
 if not public.is_admin() then raise exception 'Admin access required'; end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 5000 then raise exception 'Upload 1 to 5000 attendance records'; end if;
 select * into strict e from public.events where id=p_event;
 if e.date>now() then raise exception 'Attendance can only be imported after the webinar starts'; end if;
 if not exists(select 1 from public.certificate_templates where id=p_template) then raise exception 'Template not found'; end if;
 insert into public.attendance_batches(event_id,template_id,webinar_title,webinar_date,filename,created_by) values(p_event,p_template,e.title,e.date,p_filename,auth.uid()) returning id into b;
 for r in select value from jsonb_array_elements(p_rows) loop
  addr=lower(trim(coalesce(r->>'email',''))); u=null; n=null;
  if length(addr)>320 or length(coalesce(r->>'name',''))>200 then raise exception 'Attendance fields too long'; end if;
  select p.id,p.name into u,n from public.profiles p join auth.users a on a.id=p.id where lower(a.email)=addr and addr<>'' and not p.banned and a.email_confirmed_at is not null;
  st=case when addr='' then 'missing_email' when u is null then 'unmatched' when exists(select 1 from public.certificates where event_id=p_event and learner_id=u) then 'already_issued' else 'matched' end;
  insert into public.attendance_rows(batch_id,email,display_name,minutes,joins,learner_id,learner_name,status) values(b,addr,coalesce(r->>'name','Attendee'),(r->>'minutes')::numeric,(r->>'joins')::integer,u,n,st);
 end loop;
 return b;
end $$;

create function public.issue_attendance_certificates(p_batch uuid,p_rows uuid[]) returns integer
language plpgsql security definer set search_path='' as $$
declare b public.attendance_batches; amount integer;
begin
 if not public.is_admin() then raise exception 'Admin access required'; end if;
 if coalesce(array_length(p_rows,1),0) not between 1 and 5000 then raise exception 'Select attendees first'; end if;
 select * into strict b from public.attendance_batches where id=p_batch for update;
 if exists(select 1 from unnest(p_rows) x where not exists(select 1 from public.attendance_rows r join public.profiles p on p.id=r.learner_id join auth.users a on a.id=p.id where r.id=x and r.batch_id=p_batch and r.status in ('matched','already_issued') and not p.banned and a.email_confirmed_at is not null and lower(a.email)=r.email)) then raise exception 'Attendance selection is no longer eligible. Import the report again.'; end if;
 insert into public.certificates(learner_id,learner_name,event_id,webinar_title,webinar_date,template_id,attendance_row_id,issued_by)
 select distinct on (r.learner_id) r.learner_id,p.name,b.event_id,b.webinar_title,b.webinar_date,b.template_id,r.id,auth.uid() from public.attendance_rows r join public.profiles p on p.id=r.learner_id where r.id=any(p_rows) and r.batch_id=p_batch order by r.learner_id,r.id
 on conflict(event_id,learner_id) do nothing;
 get diagnostics amount=row_count;
 update public.attendance_rows r set status='already_issued' where r.batch_id=p_batch and exists(select 1 from public.certificates c where c.event_id=b.event_id and c.learner_id=r.learner_id);
 return amount;
end $$;

-- Public verification exposes only the printed identity, never attendance emails or templates.
create function public.verify_attendance_certificate(p_id uuid)
returns table(id uuid,learner_name text,webinar_title text,webinar_date timestamptz,issued_at timestamptz)
language sql stable security definer set search_path='' as $$
 select c.id,c.learner_name,c.webinar_title,c.webinar_date,c.issued_at from public.certificates c where c.id=p_id
$$;
revoke all on function public.import_certificate_attendance(uuid,uuid,text,jsonb),public.issue_attendance_certificates(uuid,uuid[]),public.verify_attendance_certificate(uuid) from public,anon,authenticated;
grant execute on function public.import_certificate_attendance(uuid,uuid,text,jsonb),public.issue_attendance_certificates(uuid,uuid[]) to authenticated;
grant execute on function public.verify_attendance_certificate(uuid) to anon,authenticated;

commit;
