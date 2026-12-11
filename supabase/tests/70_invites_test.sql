-- Profile pictures, direct invites, deleting a league.
reset role;
create temp table iv (k text primary key, v uuid);
grant all on iv to authenticated;
create function test.iv(key text) returns uuid language sql as $$ select v from iv where k = key $$;
set role authenticated;

-- Profile art: Scryfall images only, and only your own.
select test.as_user('dave');
update profiles set avatar_art = 'https://cards.scryfall.io/art_crop/x.jpg', avatar_artist = 'Someone', avatar_card = 'X' where id = auth.uid();
select test.ok((select avatar_art from profiles where id = auth.uid()) like 'https://cards.scryfall.io/%', 'avatar saved');
select test.must_fail($$update profiles set avatar_art = 'https://evil.example/x.jpg' where id = auth.uid()$$, 'check constraint|violates');
update profiles set avatar_art = 'https://cards.scryfall.io/hijack.jpg' where id = '00000000-0000-0000-0000-00000000000a';
select test.ok((select avatar_art from profiles where id = '00000000-0000-0000-0000-00000000000a') is null, 'can''t change someone else''s');

-- Alice makes a league and searches for players.
select test.as_user('alice');
with x as (insert into leagues (name, settings) values ('Invite test', '{"minPlayers":2,"maxPlayers":3}') returning id)
insert into iv select 'league', id from x;
select test.ok((select count(*) from search_players(test.iv('league'), 'd')) = 0, 'needs 2 letters');
select test.ok((select count(*) from search_players(test.iv('league'), 'da')) = 1, 'finds dave');
select test.ok((select count(*) from search_players(test.iv('league'), 'ali')) = 0, 'not people already in');
select test.ok((select count(*) from search_players(test.iv('league'), '%')) = 0, 'wildcards are literal');
select invite_player(test.iv('league'), '00000000-0000-0000-0000-00000000000d');
select invite_player(test.iv('league'), '00000000-0000-0000-0000-00000000000d');
select invite_player(test.iv('league'), '00000000-0000-0000-0000-00000000000c');
select test.ok((select invited from search_players(test.iv('league'), 'dave')), 'shows as invited');
select test.ok((select count(*) from league_invites where league_id = test.iv('league')) = 2, 'creator sees pending invites');
select test.must_fail($$select invite_player(test.iv('league'), '00000000-0000-0000-0000-00000000000a')$$, 'already in the league');

-- Only the creator invites or searches.
select test.as_user('bob');
select test.must_fail($$select invite_player(test.iv('league'), '00000000-0000-0000-0000-00000000000b')$$, 'only the league creator');
select test.ok((select count(*) from search_players(test.iv('league'), 'da')) = 0, 'non-creator search finds nothing');
select test.ok((select count(*) from my_invites() where league_id = test.iv('league')) = 0, 'bob has no invite');

-- Dave sees his invite on the home page and accepts; Carol declines.
select test.as_user('dave');
select test.ok((select league_name || ' from ' || invited_by_name from my_invites() where league_id = test.iv('league')) = 'Invite test from alice', 'dave sees the invite');
select answer_invite(test.iv('league'), true);
select test.ok((select count(*) from league_players where league_id = test.iv('league')) = 2, 'dave joined');
select test.ok((select count(*) from my_invites()) = 0, 'invite gone once accepted');
select test.must_fail($$select answer_invite(test.iv('league'), true)$$, 'isn’t there any more');
select test.as_user('carol');
select answer_invite(test.iv('league'), false);
select test.ok((select count(*) from league_players where league_id = test.iv('league')) = 0, 'carol declined, not in');

-- Joining by code clears an invite too; cancelling works.
select test.as_user('alice');
select invite_player(test.iv('league'), '00000000-0000-0000-0000-00000000000b');
select cancel_invite(test.iv('league'), '00000000-0000-0000-0000-00000000000b');
select test.ok((select count(*) from league_invites where league_id = test.iv('league')) = 0, 'cancelled');
select invite_player(test.iv('league'), '00000000-0000-0000-0000-00000000000b');
create temp table inv7 as select invite_code from leagues where id = test.iv('league');
grant select on inv7 to authenticated;
select test.as_user('bob');
select join_league((select invite_code from inv7));
reset role;
select test.ok((select count(*) from league_invites where league_id = test.iv('league')) = 0, 'joining by code clears the invite');
set role authenticated;

-- Deleting: only the creator, and it's gone for everyone, even once started.
reset role;
update leagues set status = 'active' where id = test.iv('league');
set role authenticated;
select test.as_user('bob');
select test.must_fail($$select delete_league(test.iv('league'))$$, 'only the league creator');
select test.as_user('alice');
select delete_league(test.iv('league'));
select test.as_user('dave');
select test.ok((select count(*) from leagues where id = test.iv('league')) = 0, 'gone for players');
reset role;
select test.ok((select count(*) from league_players where league_id = test.iv('league')) = 0, 'players removed');
-- A started league with rounds, matches and pulls deletes cleanly too (Carol's from the last test).
set role authenticated;
select test.as_user('carol');
select delete_league(id) from leagues where name = 'Master test';
reset role;
select test.ok((select count(*) from leagues where name = 'Master test') = 0, 'started league deleted');
select test.ok((select count(*) from matches m join leagues l on l.id = m.league_id where l.name = 'Reward test') > 0, 'reward league has matches');
set role authenticated;
select test.as_user('alice');
select delete_league(id) from leagues where name = 'Reward test';
reset role;
select test.ok((select count(*) from leagues where name = 'Reward test') = 0, 'league with matches, crafts and decks deleted');
select test.ok((select count(*) from crafts c where not exists (select 1 from leagues l where l.id = c.league_id)) = 0, 'no leftovers');
select 'invite tests passed';
