-- Validate the same essential lesson shape even when clients call Supabase directly.
create function private.validate_lessons() returns trigger language plpgsql set search_path='' as $$
declare lesson jsonb;
begin
 for lesson in select value from jsonb_array_elements(new.lessons) loop
  if jsonb_typeof(lesson)<>'object' or jsonb_typeof(lesson->'title') is distinct from 'string'
   or length(trim(lesson->>'title')) not between 1 and 200
   or (lesson?'text' and (jsonb_typeof(lesson->'text')<>'string' or length(lesson->>'text')>10000))
   or (lesson?'url' and (jsonb_typeof(lesson->'url')<>'string' or ((lesson->>'url')<>'' and (lesson->>'url')!~'^https://')))
  then raise exception 'Invalid lesson content' using errcode='23514'; end if;
 end loop;
 return new;
end $$;
revoke all on function private.validate_lessons() from public,anon,authenticated;
create trigger course_lessons_check before insert or update of lessons on public.courses for each row execute function private.validate_lessons();
alter table public.events add constraint events_topic_length check(length(topic)<=100);
-- Moderators only receive private-space report details where they have membership.
alter policy reports_select on public.reports using(public.is_active() and (owner=auth.uid() or (public.is_moderator() and public.can_post(post_id))));
alter policy reports_update on public.reports using(public.is_moderator() and public.can_post(post_id)) with check(public.is_moderator() and public.can_post(post_id));
alter policy reports_delete on public.reports using(public.is_moderator() and public.can_post(post_id));
