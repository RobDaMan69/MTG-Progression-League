-- Cases: your own folders of packs; the default owner's cases are visible to everyone.
reset role;
update site_config set default_packs_owner = '00000000-0000-0000-0000-00000000000b';
create temp table _alice_pack as select id from pack_types where owner_id = '00000000-0000-0000-0000-00000000000a' limit 1;
grant select on _alice_pack to authenticated;
select test.ok((select count(*) from _alice_pack) = 1, 'alice has a pack');
set role authenticated;

select test.as_user('carol');
insert into pack_cases (name) values ('Carol case');
insert into pack_case_packs (case_id, pack_type_id)
  select (select id from pack_cases where name = 'Carol case'), id from pack_types where owner_id = auth.uid() limit 2;
select test.ok((select count(*) from pack_case_packs where case_id = (select id from pack_cases where name = 'Carol case')) = 2, 'own packs go in');
insert into pack_case_packs (case_id, pack_type_id)
  select (select id from pack_cases where name = 'Carol case'), (select id from default_packs() limit 1);
select test.ok((select count(*) from pack_case_packs where case_id = (select id from pack_cases where name = 'Carol case')) = 3, 'default packs go in');
select test.must_fail($$insert into pack_case_packs (case_id, pack_type_id)
  select (select id from pack_cases where name = 'Carol case'), id from _alice_pack$$,
  'row-level security|null value');
select test.must_fail($$insert into pack_cases (owner_id, name) values ('00000000-0000-0000-0000-00000000000a', 'Fake')$$, 'row-level security');

-- Private to Carol.
select test.as_user('alice');
select test.ok((select count(*) from pack_cases where name = 'Carol case') = 0, 'others don''t see your cases');
update pack_cases set name = 'Hacked' where name = 'Carol case';
delete from pack_case_packs;
select test.as_user('carol');
select test.ok((select count(*) from pack_case_packs where case_id = (select id from pack_cases where name = 'Carol case')) = 3, 'others can''t change your cases');

-- The default owner's cases: everyone sees them, nobody else edits them.
select test.as_user('bob');
insert into pack_cases (name) values ('Bob case');
insert into pack_case_packs (case_id, pack_type_id)
  select (select id from pack_cases where name = 'Bob case'), id from pack_types where owner_id = auth.uid() limit 1;
select test.as_user('alice');
select test.ok((select count(*) from pack_cases where name = 'Bob case') = 1, 'default cases are visible');
select test.ok((select count(*) from pack_case_packs where case_id = (select id from pack_cases where name = 'Bob case')) = 1, 'with their packs');
update pack_cases set name = 'Hacked' where name = 'Bob case';
delete from pack_case_packs where case_id = (select id from pack_cases where name = 'Bob case');
select test.ok((select count(*) from pack_case_packs where case_id = (select id from pack_cases where name = 'Bob case')) = 1
  and exists (select 1 from pack_cases where name = 'Bob case'), 'default cases are read-only');
select test.must_fail($$insert into pack_case_packs (case_id, pack_type_id)
  select (select id from pack_cases where name = 'Bob case'), id from _alice_pack$$, 'row-level security|null value');

-- Deleting a pack takes it out of cases; deleting a case leaves its packs.
select test.as_user('carol');
create temp table _cc as select count(*) n from pack_types where owner_id = auth.uid();
delete from pack_cases where name = 'Carol case';
select test.ok((select count(*) from pack_types where owner_id = auth.uid()) = (select n from _cc), 'packs stay when their case goes');
set role anon;
select test.must_fail($$select * from pack_cases$$, 'permission denied');
reset role;
update site_config set default_packs_owner = null;
select 'case tests passed';
