create function public.save_space(space_id uuid,space_title text,space_visibility text,member_ids uuid[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if cardinality(member_ids)>2000 then raise exception 'Too many members' using errcode='23514'; end if;
 if space_id is null then
  insert into public.spaces(title,visibility,owner) values(space_title,space_visibility,auth.uid()) returning id into sid;
 else
  update public.spaces set title=space_title,visibility=space_visibility where id=space_id returning id into sid;
  if sid is null then raise exception 'Space not found' using errcode='23514'; end if;
 end if;
 delete from public.space_members m where m.space_id=sid and not(m.user_id=any(member_ids));
 insert into public.space_members(owner,space_id,user_id) select auth.uid(),sid,u from unnest(member_ids) u on conflict on constraint space_members_space_id_user_id_key do nothing;
 return sid;
end $$;
revoke all on function public.save_space(uuid,text,text,uuid[]) from public,anon;
grant execute on function public.save_space(uuid,text,text,uuid[]) to authenticated;
