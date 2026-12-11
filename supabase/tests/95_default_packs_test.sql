-- Default packs: one account's packs, live for everyone; only the owner edits them.
reset role;
update site_config set default_packs_owner = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select test.as_user('bob');
select save_pack_type(null, '{"name":"Bob pack","size":1,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}');

select test.as_user('carol');
select test.ok((select count(*) from default_packs()) = (select count(*) from pack_types where owner_id = '00000000-0000-0000-0000-00000000000b'),
  'everyone sees all of the owner''s packs');
select test.ok((select count(*) from default_packs()) > 0, 'there are default packs');
select test.ok(exists (select 1 from default_packs() where name = 'Bob pack'), 'the owner''s pack is a default pack');

-- Read-only for everyone else.
update pack_types set name = 'Hacked' where owner_id = '00000000-0000-0000-0000-00000000000b';
select test.ok(not exists (select 1 from pack_types where name = 'Hacked'), 'others can''t edit default packs');
select test.must_fail($$select save_pack_type((select id from default_packs() limit 1), '{"name":"x","size":1,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}')$$, 'can''t edit');

-- Live: the owner's edit shows up for others straight away.
select test.as_user('bob');
select test.ok((select count(*) from default_packs()) = 0, 'the owner has no separate default packs');
update pack_types set name = 'Bob pack v2' where name = 'Bob pack' and owner_id = auth.uid();
select test.as_user('carol');
select test.ok(exists (select 1 from default_packs() where name = 'Bob pack v2'), 'edits are live for everyone');

-- A league creator can choose a default pack during setup, but not someone else's private pack.
insert into leagues (name) values ('Defaults league');
create temp view carol_league as select id from leagues where name = 'Defaults league';
insert into league_pack_types (league_id, pack_type_id)
  select (select id from carol_league), (select id from default_packs() where name = 'Bob pack v2');
select test.ok((select count(*) from league_pack_types where league_id = (select id from carol_league)) = 1, 'default pack chosen for a league');
reset role;
create temp table alice_pack as select id from pack_types where owner_id = '00000000-0000-0000-0000-00000000000a' limit 1;
grant all on alice_pack to authenticated;
set role authenticated;
select test.as_user('carol');
select test.ok((select count(*) from alice_pack) = 1, 'alice has a private pack');
select test.must_fail($$insert into league_pack_types (league_id, pack_type_id)
  select (select id from carol_league), (select id from alice_pack)$$, 'row-level security');

-- Turned off: nobody sees them any more (outside leagues that chose them).
reset role;
update site_config set default_packs_owner = null;
set role authenticated;
select test.as_user('dave');
select test.ok((select count(*) from default_packs()) = 0, 'off: no default packs');
select test.ok(not exists (select 1 from pack_types where name = 'Bob pack v2'), 'off: private again');
reset role;
