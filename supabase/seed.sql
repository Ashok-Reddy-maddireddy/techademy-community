-- Optional fixture data for LOCAL/TEST projects only. Requires a real signed-up test admin.
-- Pass their UUID: psql "$TEST_DB_URL" -v admin_id=UUID -f supabase/seed.sql
-- Never run against production. No auth accounts or passwords are manufactured here.
begin;
insert into public.spaces(id,owner,title,visibility) values
 ('10000000-0000-4000-8000-000000000001',:'admin_id','Introductions','Public'),
 ('10000000-0000-4000-8000-000000000002',:'admin_id','Trainer planning','Private');
insert into public.posts(id,owner,space_id,text) values
 ('20000000-0000-4000-8000-000000000001',:'admin_id','10000000-0000-4000-8000-000000000001','Welcome! What would you like to learn this month?');
insert into public.courses(id,owner,title,description,lessons) values
 ('30000000-0000-4000-8000-000000000001',:'admin_id','Community orientation','Start here.','[{"title":"Welcome","text":"Introduce yourself in the community.","url":""}]');
insert into public.events(id,owner,title,description,date) values
 ('40000000-0000-4000-8000-000000000001',:'admin_id','Learner welcome session','A dummy webinar for testing.',now()+interval '7 days');
commit;
