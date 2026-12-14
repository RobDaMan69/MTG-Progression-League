-- Default pack editors (0034): an editor changes the default packs like their
-- owner, and their new packs and cases become default ones. Nobody else can.
reset role;
update site_config set default_packs_owner = '00000000-0000-0000-0000-00000000000b';
insert into default_pack_editors (user_id) values ('00000000-0000-0000-0000-00000000000c');
set role authenticated;

select test.as_user('bob');
select save_pack_type(null, '{"name":"Owner pack","size":1,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}');

-- Carol (editor): her packs are the owner's packs.
select test.as_user('carol');
select test.ok(pack_owner() = '00000000-0000-0000-0000-00000000000b', 'an editor''s packs are the owner''s');
select save_pack_type(null, '{"name":"Editor pack","size":1,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[{"name":"Zz Editor Card","img":"https://cards.scryfall.io/normal/front/a/b/ab000000-0000-0000-0000-0000000000e1.jpg","rarity":"rare"}]}');
select test.ok((select owner_id from pack_types where name = 'Editor pack') = '00000000-0000-0000-0000-00000000000b',
  'a pack an editor makes is a default pack');
select test.ok(not exists (select 1 from default_packs() where name in ('Owner pack', 'Editor pack')),
  'an editor sees the default packs as their own, not twice');
select save_pack_type((select id from pack_types where name = 'Owner pack'), '{"name":"Owner pack v2","size":1,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}');
select test.ok(exists (select 1 from pack_types where name = 'Owner pack v2'), 'an editor edits the owner''s packs');
update pack_type_cards set rarity = 'mythic' where card_name = 'Zz Editor Card';
select test.ok((select rarity from pack_type_cards where card_name = 'Zz Editor Card') = 'mythic', 'an editor changes a default pack''s cards');
insert into pack_cases (name) values ('Editor case');
select test.ok((select owner_id from pack_cases where name = 'Editor case') = '00000000-0000-0000-0000-00000000000b',
  'a case an editor makes is a default case');
update pack_cases set name = 'Editor case v2' where name = 'Editor case';
select test.ok(exists (select 1 from pack_cases where name = 'Editor case v2'), 'an editor renames default cases');

-- The owner sees the editor's pack as theirs.
select test.as_user('bob');
select test.ok(exists (select 1 from pack_types where name = 'Editor pack' and owner_id = auth.uid()), 'the owner sees it as their own');

-- Dave (neither): read-only, as before, and his own packs stay his.
select test.as_user('dave');
select test.ok(pack_owner() = auth.uid(), 'other players'' packs are their own');
select test.ok(exists (select 1 from default_packs() where name = 'Editor pack'), 'everyone gets the editor''s pack as a default pack');
update pack_types set name = 'Hacked' where name = 'Editor pack';
select test.ok(not exists (select 1 from pack_types where name = 'Hacked'), 'others still can''t edit default packs');
select test.must_fail($$select save_pack_type((select id from pack_types where name = 'Editor pack'), '{"name":"x","size":1,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}')$$, 'can''t edit');
update pack_cases set name = 'Hacked case' where name = 'Editor case v2';
select test.ok(not exists (select 1 from pack_cases where name = 'Hacked case'), 'others can''t edit default cases');
select save_pack_type(null, '{"name":"Dave own","size":1,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}');
select test.ok((select owner_id from pack_types where name = 'Dave own') = auth.uid(), 'others still make their own private packs');
select test.ok(not exists (select 1 from default_packs() where name = 'Dave own'), 'and they aren''t default packs');
reset role;
select test.as_user('dave');
select test.must_fail($$update pack_types set name = 'Hijacked' where name = 'Editor pack'$$, 'only be changed by their owner');

-- Editors can't make themselves owner or add editors.
set role authenticated;
select test.as_user('carol');
select test.must_fail($$insert into default_pack_editors (user_id) values ('00000000-0000-0000-0000-00000000000d')$$, 'permission denied');
select test.must_fail($$update site_config set default_packs_owner = auth.uid()$$, 'permission denied');

-- Leave things as other tests expect.
reset role;
delete from default_pack_editors;
update site_config set default_packs_owner = null;
