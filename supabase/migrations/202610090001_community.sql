-- Independent Supabase schema. Apply to a NEW project; never drops existing data.
create schema if not exists private;
revoke all on schema private from public;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null check(length(name) between 1 and 100),
 bio text not null default '' check(length(bio)<=2000),
 location text not null default '' check(length(location)<=100),
 role text not null default 'member' check(role in ('admin','moderator','member')),
 is_trainer boolean not null default false,
 banned boolean not null default false,
 created_at timestamptz not null default now()
);
create function public.is_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and not banned)
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and not banned)
$$;
create function public.is_moderator() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role in ('admin','moderator') and not banned)
$$;
create function public.is_trainer() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and (role='admin' or is_trainer) and not banned)
$$;
create function public.handle_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,name) values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),split_part(new.email,'@',1),'Member'),100));
 return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_signup();
create function private.guard_profile() returns trigger language plpgsql set search_path='' as $$
begin
 if auth.uid() is not null and not public.is_admin() and
 (new.role<>old.role or new.banned<>old.banned or new.is_trainer<>old.is_trainer or new.id<>old.id or new.created_at<>old.created_at)
 then raise exception 'Only administrators can change account permissions' using errcode='42501'; end if;
 return new;
end $$;
create trigger protect_profile before update on public.profiles for each row execute function private.guard_profile();
create table public.space_groups (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), title text not null check(length(title) between 1 and 200));
create index space_groups_owner_idx on public.space_groups(owner);
create index space_groups_feed_idx on public.space_groups(created_at desc,id desc);
create table public.spaces (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), title text not null check(length(title) between 1 and 200), group_id uuid references public.space_groups(id) on delete set null, visibility text not null default 'Public' check(visibility in ('Public','Private')));
create index spaces_owner_idx on public.spaces(owner);
create index spaces_feed_idx on public.spaces(created_at desc,id desc);
create table public.space_members (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), space_id uuid not null references public.spaces(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, unique(space_id,user_id));
create index space_members_owner_idx on public.space_members(owner);
create index space_members_feed_idx on public.space_members(created_at desc,id desc);
create table public.files (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), object_key text not null unique, filename text not null, mime text not null check(mime in ('image/jpeg','image/png','image/webp','application/pdf')), size_bytes integer not null check(size_bytes between 1 and 10485760), status text not null default 'pending' check(status in ('pending','ready')), space_id uuid references public.spaces(id) on delete cascade);
create index files_owner_idx on public.files(owner);
create index files_feed_idx on public.files(created_at desc,id desc);
create table public.posts (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), space_id uuid references public.spaces(id) on delete cascade, text text not null check(length(trim(text)) between 1 and 10000), image text not null default '' check(image='' or image ~ '^https://'), file_id uuid references public.files(id));
create index posts_owner_idx on public.posts(owner);
create index posts_feed_idx on public.posts(created_at desc,id desc);
create table public.comments (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), post_id uuid not null references public.posts(id) on delete cascade, text text not null check(length(trim(text)) between 1 and 3000));
create index comments_owner_idx on public.comments(owner);
create index comments_feed_idx on public.comments(created_at desc,id desc);
create table public.likes (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), post_id uuid not null references public.posts(id) on delete cascade, unique(owner,post_id));
create index likes_owner_idx on public.likes(owner);
create index likes_feed_idx on public.likes(created_at desc,id desc);
create table public.bookmarks (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), post_id uuid not null references public.posts(id) on delete cascade, unique(owner,post_id));
create index bookmarks_owner_idx on public.bookmarks(owner);
create index bookmarks_feed_idx on public.bookmarks(created_at desc,id desc);
create table public.courses (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), title text not null check(length(title) between 1 and 200), description text not null default '' check(length(description)<=10000), lessons jsonb not null default '[]' check(jsonb_typeof(lessons)='array' and jsonb_array_length(lessons)<=200));
create index courses_owner_idx on public.courses(owner);
create index courses_feed_idx on public.courses(created_at desc,id desc);
create table public.enrollments (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), course_id uuid not null references public.courses(id) on delete cascade, unique(owner,course_id));
create index enrollments_owner_idx on public.enrollments(owner);
create index enrollments_feed_idx on public.enrollments(created_at desc,id desc);
create table public.progress (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), course_id uuid not null references public.courses(id) on delete cascade, lesson integer not null check(lesson>=0), unique(owner,course_id,lesson));
create index progress_owner_idx on public.progress(owner);
create index progress_feed_idx on public.progress(created_at desc,id desc);
create table public.events (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), title text not null check(length(title) between 1 and 200), description text not null default '' check(length(description)<=10000), topic text not null default '', date timestamptz not null, url text not null default '' check(url='' or url ~ '^https://'));
create index events_owner_idx on public.events(owner);
create index events_feed_idx on public.events(created_at desc,id desc);
create table public.rsvps (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), event_id uuid not null references public.events(id) on delete cascade, unique(owner,event_id));
create index rsvps_owner_idx on public.rsvps(owner);
create index rsvps_feed_idx on public.rsvps(created_at desc,id desc);
create table public.connections (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), to_user uuid not null references public.profiles(id) on delete cascade, check(owner<>to_user), unique(owner,to_user));
create index connections_owner_idx on public.connections(owner);
create index connections_feed_idx on public.connections(created_at desc,id desc);
create table public.messages (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), to_user uuid not null references public.profiles(id) on delete cascade, text text not null check(length(trim(text)) between 1 and 5000), check(owner<>to_user));
create index messages_owner_idx on public.messages(owner);
create index messages_feed_idx on public.messages(created_at desc,id desc);
create table public.notifications (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), recipient uuid not null references public.profiles(id) on delete cascade, text text not null, post_id uuid references public.posts(id) on delete cascade, message_id uuid references public.messages(id) on delete cascade, read_at timestamptz);
create index notifications_owner_idx on public.notifications(owner);
create index notifications_feed_idx on public.notifications(created_at desc,id desc);
create table public.reports (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid() references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), post_id uuid not null references public.posts(id) on delete cascade, reason text not null check(length(trim(reason)) between 1 and 1000), resolved boolean not null default false, unique(owner,post_id));
create index reports_owner_idx on public.reports(owner);
create index reports_feed_idx on public.reports(created_at desc,id desc);
create index spaces_group_id_idx on public.spaces(group_id);
create index space_members_space_id_idx on public.space_members(space_id);
create index space_members_user_id_idx on public.space_members(user_id);
create index files_space_id_idx on public.files(space_id);
create index posts_file_id_idx on public.posts(file_id);
create index posts_space_id_idx on public.posts(space_id);
create index comments_post_id_idx on public.comments(post_id);
create index likes_post_id_idx on public.likes(post_id);
create index bookmarks_post_id_idx on public.bookmarks(post_id);
create index enrollments_course_id_idx on public.enrollments(course_id);
create index progress_course_id_idx on public.progress(course_id);
create index rsvps_event_id_idx on public.rsvps(event_id);
create index connections_to_user_idx on public.connections(to_user);
create index messages_to_user_idx on public.messages(to_user);
create index notifications_recipient_idx on public.notifications(recipient);
create index notifications_post_id_idx on public.notifications(post_id);
create index notifications_message_id_idx on public.notifications(message_id);
create index reports_post_id_idx on public.reports(post_id);

create index posts_space_feed_idx on public.posts(space_id,created_at desc,id desc);
create function public.can_space(s uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active() and (s is null or exists(select 1 from public.spaces x where x.id=s and
 (x.visibility='Public' or public.is_admin() or x.owner=auth.uid() or exists(select 1 from public.space_members m where m.space_id=s and m.user_id=auth.uid()))))
$$;
create function public.can_post(p uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.posts where id=p and public.can_space(space_id))
$$;
create function public.can_file(f uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active() and exists(select 1 from public.files x where x.id=f and (x.owner=auth.uid() or public.is_admin()
 or (x.status='ready' and exists(select 1 from public.posts p where p.file_id=f and public.can_space(p.space_id)))))
$$;
create function private.guard_record() returns trigger language plpgsql set search_path='' as $$
begin
 if auth.uid() is not null and (new.id<>old.id or new.owner<>old.owner or new.created_at<>old.created_at)
 then raise exception 'Record identity cannot change' using errcode='42501'; end if;
 return new;
end $$;
create function private.validate_post_file() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.file_id is not null and not exists(select 1 from public.files f where f.id=new.file_id and f.status='ready' and f.owner=new.owner and f.space_id is not distinct from new.space_id)
 then raise exception 'Attachment does not belong to this author and space' using errcode='42501'; end if;
 return new;
end $$;
create trigger post_file_check before insert or update on public.posts for each row execute function private.validate_post_file();
create function private.check_progress() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.enrollments where owner=new.owner and course_id=new.course_id)
 or not exists(select 1 from public.courses where id=new.course_id and new.lesson<jsonb_array_length(lessons))
 then raise exception 'Enrolment and a valid lesson are required' using errcode='23514'; end if;
 return new;
end $$;
create trigger progress_check before insert or update on public.progress for each row execute function private.check_progress();
create table private.rate_buckets(user_id uuid not null, action text not null, bucket bigint not null, hits integer not null, primary key(user_id,action,bucket));
create function private.check_rate() returns trigger language plpgsql security definer set search_path='' as $$
declare n integer; lim integer;
begin
 if auth.uid() is null then return new; end if;
 lim:=case when tg_table_name='posts' then 5 when tg_table_name='comments' then 20 else 30 end;
 insert into private.rate_buckets values(auth.uid(),tg_table_name,floor(extract(epoch from now())/60)::bigint,1)
 on conflict(user_id,action,bucket) do update set hits=private.rate_buckets.hits+1 returning hits into n;
 if n>lim then raise exception 'Too many requests; try again in a minute' using errcode='P0001'; end if;
 delete from private.rate_buckets where user_id=auth.uid() and bucket<floor(extract(epoch from now())/60)::bigint-60;
 return new;
end $$;
create trigger rate_limit before insert on public.posts for each row execute function private.check_rate();
create trigger rate_limit before insert on public.comments for each row execute function private.check_rate();
create trigger rate_limit before insert on public.messages for each row execute function private.check_rate();
create trigger rate_limit before insert on public.reports for each row execute function private.check_rate();
alter table public.profiles enable row level security;
grant select,insert,update,delete on public.profiles to authenticated;
grant all on public.profiles to service_role;
create policy profiles_select on public.profiles for select to authenticated using (public.is_active() and (public.is_active()));
create policy profiles_update on public.profiles for update to authenticated using (public.is_active() and (id=auth.uid() or public.is_admin())) with check (public.is_active() and (id=auth.uid() or public.is_admin()));
alter table public.space_groups enable row level security;
grant select,insert,update,delete on public.space_groups to authenticated;
grant all on public.space_groups to service_role;
create trigger guard_identity before update on public.space_groups for each row execute function private.guard_record();
create policy space_groups_select on public.space_groups for select to authenticated using (public.is_active() and (public.is_active()));
create policy space_groups_insert on public.space_groups for insert to authenticated with check (public.is_active() and (public.is_admin()) and owner=auth.uid());
create policy space_groups_update on public.space_groups for update to authenticated using (public.is_active() and (public.is_admin())) with check (public.is_active() and (public.is_admin()));
create policy space_groups_delete on public.space_groups for delete to authenticated using (public.is_active() and (public.is_admin()));
alter table public.spaces enable row level security;
grant select,insert,update,delete on public.spaces to authenticated;
grant all on public.spaces to service_role;
create trigger guard_identity before update on public.spaces for each row execute function private.guard_record();
create policy spaces_select on public.spaces for select to authenticated using (public.is_active() and (public.can_space(id)));
create policy spaces_insert on public.spaces for insert to authenticated with check (public.is_active() and (public.is_admin()) and owner=auth.uid());
create policy spaces_update on public.spaces for update to authenticated using (public.is_active() and (public.is_admin())) with check (public.is_active() and (public.is_admin()));
create policy spaces_delete on public.spaces for delete to authenticated using (public.is_active() and (public.is_admin()));
alter table public.space_members enable row level security;
grant select,insert,update,delete on public.space_members to authenticated;
grant all on public.space_members to service_role;
create trigger guard_identity before update on public.space_members for each row execute function private.guard_record();
create policy space_members_select on public.space_members for select to authenticated using (public.is_active() and (public.can_space(space_id)));
create policy space_members_insert on public.space_members for insert to authenticated with check (public.is_active() and (public.is_admin()) and owner=auth.uid());
create policy space_members_update on public.space_members for update to authenticated using (public.is_active() and (public.is_admin())) with check (public.is_active() and (public.is_admin()));
create policy space_members_delete on public.space_members for delete to authenticated using (public.is_active() and (public.is_admin()));
alter table public.files enable row level security;
grant select,insert,update,delete on public.files to authenticated;
grant all on public.files to service_role;
create trigger guard_identity before update on public.files for each row execute function private.guard_record();
create policy files_select on public.files for select to authenticated using (public.is_active() and (public.can_file(id)));
alter table public.posts enable row level security;
grant select,insert,update,delete on public.posts to authenticated;
grant all on public.posts to service_role;
create trigger guard_identity before update on public.posts for each row execute function private.guard_record();
create policy posts_select on public.posts for select to authenticated using (public.is_active() and (public.can_space(space_id)));
create policy posts_insert on public.posts for insert to authenticated with check (public.is_active() and (owner=auth.uid() and public.can_space(space_id)) and owner=auth.uid());
create policy posts_update on public.posts for update to authenticated using (public.is_active() and (public.can_space(space_id) and (owner=auth.uid() or public.is_moderator()))) with check (public.is_active() and (public.can_space(space_id) and (owner=auth.uid() or public.is_moderator())));
create policy posts_delete on public.posts for delete to authenticated using (public.is_active() and (public.can_space(space_id) and (owner=auth.uid() or public.is_moderator())));
alter table public.comments enable row level security;
grant select,insert,update,delete on public.comments to authenticated;
grant all on public.comments to service_role;
create trigger guard_identity before update on public.comments for each row execute function private.guard_record();
create policy comments_select on public.comments for select to authenticated using (public.is_active() and (public.can_post(post_id)));
create policy comments_insert on public.comments for insert to authenticated with check (public.is_active() and (owner=auth.uid() and public.can_post(post_id)) and owner=auth.uid());
create policy comments_update on public.comments for update to authenticated using (public.is_active() and (public.can_post(post_id) and (owner=auth.uid() or public.is_moderator()))) with check (public.is_active() and (public.can_post(post_id) and (owner=auth.uid() or public.is_moderator())));
create policy comments_delete on public.comments for delete to authenticated using (public.is_active() and (public.can_post(post_id) and (owner=auth.uid() or public.is_moderator())));
alter table public.likes enable row level security;
grant select,insert,update,delete on public.likes to authenticated;
grant all on public.likes to service_role;
create trigger guard_identity before update on public.likes for each row execute function private.guard_record();
create policy likes_select on public.likes for select to authenticated using (public.is_active() and (public.can_post(post_id)));
create policy likes_insert on public.likes for insert to authenticated with check (public.is_active() and (owner=auth.uid() and public.can_post(post_id)) and owner=auth.uid());
create policy likes_delete on public.likes for delete to authenticated using (public.is_active() and (owner=auth.uid()));
alter table public.bookmarks enable row level security;
grant select,insert,update,delete on public.bookmarks to authenticated;
grant all on public.bookmarks to service_role;
create trigger guard_identity before update on public.bookmarks for each row execute function private.guard_record();
create policy bookmarks_select on public.bookmarks for select to authenticated using (public.is_active() and (owner=auth.uid() and public.can_post(post_id)));
create policy bookmarks_insert on public.bookmarks for insert to authenticated with check (public.is_active() and (owner=auth.uid() and public.can_post(post_id)) and owner=auth.uid());
create policy bookmarks_delete on public.bookmarks for delete to authenticated using (public.is_active() and (owner=auth.uid()));
alter table public.courses enable row level security;
grant select,insert,update,delete on public.courses to authenticated;
grant all on public.courses to service_role;
create trigger guard_identity before update on public.courses for each row execute function private.guard_record();
create policy courses_select on public.courses for select to authenticated using (public.is_active() and (true));
create policy courses_insert on public.courses for insert to authenticated with check (public.is_active() and (public.is_trainer()) and owner=auth.uid());
create policy courses_update on public.courses for update to authenticated using (public.is_active() and (public.is_admin() or (owner=auth.uid() and public.is_trainer()))) with check (public.is_active() and (public.is_admin() or (owner=auth.uid() and public.is_trainer())));
create policy courses_delete on public.courses for delete to authenticated using (public.is_active() and (public.is_admin() or (owner=auth.uid() and public.is_trainer())));
alter table public.events enable row level security;
grant select,insert,update,delete on public.events to authenticated;
grant all on public.events to service_role;
create trigger guard_identity before update on public.events for each row execute function private.guard_record();
create policy events_select on public.events for select to authenticated using (public.is_active() and (true));
create policy events_insert on public.events for insert to authenticated with check (public.is_active() and (public.is_trainer()) and owner=auth.uid());
create policy events_update on public.events for update to authenticated using (public.is_active() and (public.is_admin() or (owner=auth.uid() and public.is_trainer()))) with check (public.is_active() and (public.is_admin() or (owner=auth.uid() and public.is_trainer())));
create policy events_delete on public.events for delete to authenticated using (public.is_active() and (public.is_admin() or (owner=auth.uid() and public.is_trainer())));
alter table public.enrollments enable row level security;
grant select,insert,update,delete on public.enrollments to authenticated;
grant all on public.enrollments to service_role;
create trigger guard_identity before update on public.enrollments for each row execute function private.guard_record();
create policy enrollments_select on public.enrollments for select to authenticated using (public.is_active() and (owner=auth.uid()));
create policy enrollments_insert on public.enrollments for insert to authenticated with check (public.is_active() and (owner=auth.uid()) and owner=auth.uid());
create policy enrollments_delete on public.enrollments for delete to authenticated using (public.is_active() and (owner=auth.uid()));
alter table public.progress enable row level security;
grant select,insert,update,delete on public.progress to authenticated;
grant all on public.progress to service_role;
create trigger guard_identity before update on public.progress for each row execute function private.guard_record();
create policy progress_select on public.progress for select to authenticated using (public.is_active() and (owner=auth.uid()));
create policy progress_insert on public.progress for insert to authenticated with check (public.is_active() and (owner=auth.uid()) and owner=auth.uid());
create policy progress_delete on public.progress for delete to authenticated using (public.is_active() and (owner=auth.uid()));
alter table public.rsvps enable row level security;
grant select,insert,update,delete on public.rsvps to authenticated;
grant all on public.rsvps to service_role;
create trigger guard_identity before update on public.rsvps for each row execute function private.guard_record();
create policy rsvps_select on public.rsvps for select to authenticated using (public.is_active() and (owner=auth.uid()));
create policy rsvps_insert on public.rsvps for insert to authenticated with check (public.is_active() and (owner=auth.uid()) and owner=auth.uid());
create policy rsvps_delete on public.rsvps for delete to authenticated using (public.is_active() and (owner=auth.uid()));
alter table public.connections enable row level security;
grant select,insert,update,delete on public.connections to authenticated;
grant all on public.connections to service_role;
create trigger guard_identity before update on public.connections for each row execute function private.guard_record();
create policy connections_select on public.connections for select to authenticated using (public.is_active() and (owner=auth.uid()));
create policy connections_insert on public.connections for insert to authenticated with check (public.is_active() and (owner=auth.uid()) and owner=auth.uid());
create policy connections_delete on public.connections for delete to authenticated using (public.is_active() and (owner=auth.uid()));
alter table public.messages enable row level security;
grant select,insert,update,delete on public.messages to authenticated;
grant all on public.messages to service_role;
create trigger guard_identity before update on public.messages for each row execute function private.guard_record();
create policy messages_select on public.messages for select to authenticated using (public.is_active() and (owner=auth.uid() or to_user=auth.uid()));
create policy messages_insert on public.messages for insert to authenticated with check (public.is_active() and (owner=auth.uid()) and owner=auth.uid());
create policy messages_delete on public.messages for delete to authenticated using (public.is_active() and (owner=auth.uid()));
alter table public.notifications enable row level security;
grant select,insert,update,delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
create trigger guard_identity before update on public.notifications for each row execute function private.guard_record();
create policy notifications_select on public.notifications for select to authenticated using (public.is_active() and (recipient=auth.uid()));
create policy notifications_update on public.notifications for update to authenticated using (public.is_active() and (recipient=auth.uid())) with check (public.is_active() and (recipient=auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated using (public.is_active() and (recipient=auth.uid()));
alter table public.reports enable row level security;
grant select,insert,update,delete on public.reports to authenticated;
grant all on public.reports to service_role;
create trigger guard_identity before update on public.reports for each row execute function private.guard_record();
create policy reports_select on public.reports for select to authenticated using (public.is_active() and (owner=auth.uid() or public.is_moderator()));
create policy reports_insert on public.reports for insert to authenticated with check (public.is_active() and (owner=auth.uid() and public.can_post(post_id)) and owner=auth.uid());
create policy reports_update on public.reports for update to authenticated using (public.is_active() and (public.is_moderator())) with check (public.is_active() and (public.is_moderator()));
create policy reports_delete on public.reports for delete to authenticated using (public.is_active() and (public.is_moderator()));

-- Limit mutable notification fields, even for the recipient.
revoke update on public.notifications from authenticated;
grant update(read_at) on public.notifications to authenticated;
create function private.notify_activity() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if tg_table_name='messages' then
  insert into public.notifications(owner,recipient,text,message_id) values(new.owner,new.to_user,'You received a message',new.id);
 else
  select owner into target from public.posts where id=new.post_id;
  if target<>new.owner then insert into public.notifications(owner,recipient,text,post_id) values(new.owner,target,'Someone commented on your post',new.post_id); end if;
 end if;
 return new;
end $$;
create trigger notify_comment after insert on public.comments for each row execute function private.notify_activity();
create trigger notify_message after insert on public.messages for each row execute function private.notify_activity();
-- Realtime sends changes only when the subscriber's RLS policies permit access.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.posts,public.comments,public.likes,public.messages,public.notifications;
 end if;
end $$;
revoke all on all functions in schema private from public,anon,authenticated;
revoke all on function public.handle_signup() from public,anon,authenticated;
revoke all on function public.is_active() from public,anon; grant execute on function public.is_active() to authenticated,service_role;
revoke all on function public.is_admin() from public,anon; grant execute on function public.is_admin() to authenticated,service_role;
revoke all on function public.is_moderator() from public,anon; grant execute on function public.is_moderator() to authenticated,service_role;
revoke all on function public.is_trainer() from public,anon; grant execute on function public.is_trainer() to authenticated,service_role;
revoke all on function public.can_space(uuid) from public,anon; grant execute on function public.can_space(uuid) to authenticated,service_role;
revoke all on function public.can_post(uuid) from public,anon; grant execute on function public.can_post(uuid) to authenticated,service_role;
revoke all on function public.can_file(uuid) from public,anon; grant execute on function public.can_file(uuid) to authenticated,service_role;
