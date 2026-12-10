-- Policy tests. Each block acts as one user, like a request from the app.
create schema test;
grant usage on schema test to anon, authenticated;
alter default privileges in schema test grant execute on functions to anon, authenticated;

create function test.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',
    case who when 'alice' then '00000000-0000-0000-0000-00000000000a'
             when 'bob'   then '00000000-0000-0000-0000-00000000000b'
             when 'carol' then '00000000-0000-0000-0000-00000000000c'
             when 'dave'  then '00000000-0000-0000-0000-00000000000d'
             else '' end, false);
end $$;

-- Run sql; it must fail with a message matching pattern (or be blocked by RLS).
create function test.must_fail(sql text, pattern text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlerrm !~* pattern then raise exception 'expected "%", got "%" for: %', pattern, sqlerrm, sql; end if;
    return;
  end;
  raise exception 'expected an error for: %', sql;
end $$;

create function test.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAILED: %', what; end if;
end $$;
grant execute on all functions in schema test to anon, authenticated;

-- Users sign up: profiles appear with a sensible name.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000000b', null, '{"full_name":"Bob D","custom_claims":{"global_name":"Bobby"}}'),
  ('00000000-0000-0000-0000-00000000000c', 'carol@example.com', '{"full_name":"Carol"}'),
  ('00000000-0000-0000-0000-00000000000d', 'dave@example.com', '{}');
select test.ok((select display_name from profiles where id = '00000000-0000-0000-0000-00000000000a') = 'alice', 'email name');
select test.ok((select display_name from profiles where id = '00000000-0000-0000-0000-00000000000b') = 'Bobby', 'discord name');

set role authenticated;

-- Alice creates a league (max 3 players) and becomes its first player.
select test.as_user('alice');
create temp table ids as
  with l as (insert into leagues (name, settings) values ('Friday league', '{"maxPlayers":3}') returning id, invite_code)
  select * from l;
grant all on ids to authenticated;
select test.ok((select count(*) from league_players where league_id = (select id from ids)) = 1, 'creator joined');
select test.ok((select creator_id from leagues) = auth.uid(), 'creator set');

-- Nobody can create a league for someone else, or one that's already active.
select test.must_fail($$insert into leagues (name, creator_id) values ('x', '00000000-0000-0000-0000-00000000000b')$$, 'row-level security');
select test.must_fail($$insert into leagues (name, status) values ('x', 'active')$$, 'row-level security');
select test.must_fail($$insert into league_players (league_id, user_id) select id, '00000000-0000-0000-0000-00000000000b' from ids$$, 'row-level security|permission denied');

-- Bob can't see it until he joins with the code.
select test.as_user('bob');
select test.ok((select count(*) from leagues) = 0, 'outsider sees no league');
select test.ok((select name from league_preview((select lower(invite_code) from ids))) = 'Friday league', 'preview by code');
select test.must_fail($$select join_league('WRONG123')$$, 'no league has that invite code');
select test.ok(join_league((select invite_code from ids)) = (select id from ids), 'bob joins');
select test.ok(join_league((select invite_code from ids)) = (select id from ids), 'joining twice is harmless');
select test.ok((select count(*) from leagues) = 1, 'member sees league');
select test.ok((select count(*) from league_players) = 2, 'member sees players');

-- Bob is not the creator: no settings changes, no pack design.
update leagues set name = 'Bob''s now';
select test.ok((select name from leagues) = 'Friday league', 'player cannot rename');
create temp table bobpack as select save_pack_type(null, '{"name":"Bob pack","size":15,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}') as id;
grant all on bobpack to authenticated;
select test.must_fail($$insert into league_pack_types (league_id, pack_type_id) select ids.id, bobpack.id from ids, bobpack$$, 'row-level security');

-- Carol joins; Dave finds it full.
select test.as_user('carol');
select join_league((select invite_code from ids));
select test.as_user('dave');
select test.must_fail($$select join_league((select invite_code from ids))$$, 'full');

-- Signed-out visitors can't join or list leagues; with a code they see the invite (0009).
grant select on ids to anon;
select test.as_user('');
set role anon;
select test.must_fail($$select join_league((select invite_code from ids))$$, 'permission denied');
select test.ok((select count(*) from league_preview('X')) = 0, 'wrong code: nothing');
select test.ok((select creator_name from league_preview((select invite_code from ids))) = 'alice', 'invite preview signed out');
select test.must_fail($$select count(*) from leagues$$, 'permission denied');
set role authenticated;

-- Alice designs a pack in her collection: cards go into the cache too.
select test.as_user('alice');
create temp table pack as select save_pack_type(null, $j${
  "name": "Artifacts", "size": 15,
  "cover": {"art": "https://cards.scryfall.io/art_crop/a.jpg", "artist": "G. Rutkowski"},
  "odds": {"common":{"g":10,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2}},
  "cards": [{"name":"Sol Ring","img":"https://cards.scryfall.io/normal/s.jpg","rarity":"rare"},
            {"name":"Juggernaut","img":"https://cards.scryfall.io/normal/j.jpg","rarity":"common"},
            {"name":"Juggernaut","img":"https://cards.scryfall.io/normal/j.jpg","rarity":"common"}]
}$j$::jsonb) as id;
grant all on pack to authenticated;
select test.ok((select owner_id from pack_types where id = (select id from pack)) = auth.uid(), 'pack owned by alice');
select test.ok((select count(*) from pack_type_cards) = 2, 'pack cards saved, duplicate dropped');
select test.ok((select cover_artist from pack_types where id = (select id from pack)) = 'G. Rutkowski', 'cover saved');
select test.ok((select string_agg(card_name, ',' order by position) from pack_type_cards) = 'Sol Ring,Juggernaut', 'card order kept');
select test.ok((select count(*) from pack_types) = 1, 'alice does not see bob''s pack');

-- A second pack she keeps to herself.
create temp table secret as select save_pack_type(null, '{"name":"Secret","size":5,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}') as id;
grant all on secret to authenticated;

-- Saving again replaces the card list.
select save_pack_type((select id from pack), $j${"name":"Artifacts 2","size":10,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},
  "cards":[{"name":"Sol Ring","img":"https://cards.scryfall.io/normal/s.jpg","rarity":"mythic"}]}$j$::jsonb);
select test.ok((select string_agg(card_name || ':' || rarity, ',') from pack_type_cards) = 'Sol Ring:mythic', 'cards replaced');
select test.ok((select name from pack_types where id = (select id from pack)) = 'Artifacts 2', 'pack renamed');

-- Bad data is refused.
select test.must_fail($$select save_pack_type(null, '{"name":"x","size":15,"odds":{"common":{"g":1,"w":1}},"cards":[]}')$$, 'valid_odds|check');
select test.must_fail($$select save_pack_type(null, '{"name":"x","size":15,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[{"name":"Evil","img":"https://evil.example/x.jpg","rarity":"rare"}]}')$$, 'check');
select test.must_fail($$select save_pack_type(null, '{"name":"x","size":15,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[{"name":"Sol Ring","img":"https://cards.scryfall.io/n.jpg","rarity":"special"}]}')$$, 'check');

-- She chooses Artifacts for the league.
insert into league_pack_types (league_id, pack_type_id) select ids.id, pack.id from ids, pack;

-- Players see the chosen pack only; outsiders see nothing.
select test.as_user('bob');
select test.ok((select string_agg(name, ',') from pack_types where owner_id <> auth.uid()) = 'Artifacts 2', 'player sees only the chosen pack');
select test.ok((select count(*) from pack_type_cards) = 1, 'player sees its cards');
select test.ok((select count(*) from league_pack_types) = 1, 'player sees the league''s pack list');
select test.must_fail($$select save_pack_type((select id from pack), '{"name":"mine now","size":15,"odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}')$$, 'can''t edit this pack');
delete from league_pack_types;
update pack_types set name = 'hacked';
select test.ok((select count(*) from league_pack_types) = 1, 'player cannot remove league packs');
select test.as_user('dave');
select test.ok((select count(*) from pack_types) = 0 and (select count(*) from pack_type_cards) = 0, 'outsider sees no packs');
select test.as_user('alice');
select test.ok((select name from pack_types where id = (select id from pack)) = 'Artifacts 2', 'nobody else renamed it');

-- Leaving and removing during setup.
select test.as_user('alice');
delete from league_players where user_id = auth.uid();
select test.ok((select count(*) from league_players where user_id = auth.uid()) = 1, 'creator cannot leave');
delete from league_players where user_id = '00000000-0000-0000-0000-00000000000c';
select test.ok((select count(*) from league_players) = 2, 'creator removes carol');
select test.as_user('bob');
delete from league_players where user_id = '00000000-0000-0000-0000-00000000000a';
select test.ok((select count(*) from league_players) = 2, 'player cannot remove others');
delete from league_players where user_id = auth.uid();
select test.ok((select count(*) from leagues) = 0, 'bob left and no longer sees the league');
select test.ok((select count(*) from pack_types where owner_id <> auth.uid()) = 0, 'after leaving, bob no longer sees the league''s packs');

-- Names: everyone signed in can read; only you can change yours.
select test.as_user('dave');
update profiles set display_name = 'hacked' where id = '00000000-0000-0000-0000-00000000000a';
update profiles set display_name = 'Dave M' where id = auth.uid();
reset role;
select test.ok((select display_name from profiles where id = '00000000-0000-0000-0000-00000000000a') = 'alice', 'cannot rename others');
select test.ok((select display_name from profiles where id = '00000000-0000-0000-0000-00000000000d') = 'Dave M', 'rename yourself');

-- Once the league starts, settings and packs are frozen.
update leagues set status = 'active';
set role authenticated;
select test.as_user('alice');
update leagues set settings = '{"winsToWin":1}';
reset role;
select test.ok((select settings ->> 'winsToWin' from leagues) is null, 'settings frozen after start');
set role authenticated;
select test.as_user('alice');
select test.must_fail($$insert into league_pack_types (league_id, pack_type_id) select ids.id, secret.id from ids, secret$$, 'row-level security');
delete from league_pack_types;
select test.ok((select count(*) from league_pack_types) = 1, 'league packs frozen after start');
reset role;
select 'policy tests passed' as result;
