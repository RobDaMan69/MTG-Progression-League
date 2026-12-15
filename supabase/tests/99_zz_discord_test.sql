-- The Discord bot (0035): messages queue up for round starts, pairings, reports
-- and 24-hour reminders; the bot reads them and reports matches only with the secret.
reset role;
update site_config set bot_secret = 'test-secret-0123456789abcdef';
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  ('00000000-0000-0000-0000-00000000000a', 'discord', 'd-alice', '{"sub":"d-alice"}'),
  ('00000000-0000-0000-0000-00000000000b', 'discord', 'd-bob', '{"sub":"d-bob"}');
delete from discord_outbox;

create temp table dz (k text primary key, v uuid);
grant all on dz to anon, authenticated;
with x as (insert into leagues (name, creator_id, status, current_round, settings)
           values ('Discord league', '00000000-0000-0000-0000-00000000000a', 'active', 1, '{"matchFormat":"bo1"}') returning id)
insert into dz select 'l', id from x;
insert into league_players (league_id, user_id) values
  ((select v from dz where k = 'l'), '00000000-0000-0000-0000-00000000000b'),
  ((select v from dz where k = 'l'), '00000000-0000-0000-0000-00000000000c')
on conflict do nothing;

-- A round starts: everyone hears about it.
insert into rounds (league_id, number, state) values ((select v from dz where k = 'l'), 1, 'opening');
select test.ok((select count(*) from discord_outbox where kind = 'round_start' and league_id = (select v from dz where k = 'l')) = 3,
  'round start: a message for every player');

-- Pairings once everyone has locked.
with x as (insert into matches (league_id, round, slot, player_a, player_b)
           values ((select v from dz where k = 'l'), 1, 1, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') returning id)
insert into dz select 'm', id from x;
update rounds set state = 'playing' where league_id = (select v from dz where k = 'l');
select test.ok((select count(*) from discord_outbox where kind = 'pairings' and league_id = (select v from dz where k = 'l')) = 2,
  'pairings: a message for each paired player');

-- The bot needs the secret.
set role anon;
select test.must_fail($$select bot_take('wrong-secret-0123456789')$$, 'Not allowed');
select test.must_fail($$select bot_take(null)$$, 'Not allowed');
select test.must_fail($$select * from discord_outbox$$, 'permission denied');
create temp table taken as select bot_take('test-secret-0123456789abcdef') j;
select test.ok((select jsonb_array_length(j -> 'items') from taken) = 4,
  'sends to players with Discord only (alice and bob: start and pairings)');
select test.ok((select bool_and(x ->> 'discord' in ('d-alice', 'd-bob')) from taken, jsonb_array_elements(j -> 'items') x), 'with their Discord ids');
select test.ok((select x -> 'matches' -> 0 ->> 'opponent' is not null from taken, jsonb_array_elements(j -> 'items') x
                where x ->> 'kind' = 'pairings' limit 1), 'pairings name the opponent');
select test.ok((select jsonb_array_length(bot_take('test-secret-0123456789abcdef') -> 'items')) = 0, 'each message goes once');

-- Reporting from Discord acts as that player, with the site's own rules.
select test.must_fail($$select bot_report('test-secret-0123456789abcdef', 'd-nobody', (select v from dz where k = 'm'), 'win')$$, 'Sign in');
select test.must_fail($$select bot_report('wrong-secret-0123456789', 'd-alice', (select v from dz where k = 'm'), 'win')$$, 'Not allowed');
select bot_report('test-secret-0123456789abcdef', 'd-alice', (select v from dz where k = 'm'), 'win');
reset role;
select test.ok((select reported_by = '00000000-0000-0000-0000-00000000000a' and winner = reported_by from matches where id = (select v from dz where k = 'm')),
  'alice reported a win from Discord');
select test.ok(exists (select 1 from discord_outbox where kind = 'confirm' and user_id = '00000000-0000-0000-0000-00000000000b' and sent_at is null),
  'bob is asked to confirm');
set role anon;
select test.must_fail($$select bot_confirm('test-secret-0123456789abcdef', 'd-alice', (select v from dz where k = 'm'))$$, 'opponent has to confirm');
select test.ok((select bot_matches('test-secret-0123456789abcdef', 'd-bob') -> 'matches' -> 0 ->> 'reportedByThem')::boolean,
  'bob sees alice''s report');
select bot_confirm('test-secret-0123456789abcdef', 'd-bob', (select v from dz where k = 'm'));
reset role;
select test.ok((select confirmed from matches where id = (select v from dz where k = 'm')), 'bob confirmed from Discord');

-- 24 hours in, players without a locked deck get one reminder.
with x as (insert into leagues (name, creator_id, status, current_round)
           values ('Reminder league', '00000000-0000-0000-0000-00000000000a', 'active', 1) returning id)
insert into dz select 'l2', id from x;
insert into league_players (league_id, user_id) values ((select v from dz where k = 'l2'), '00000000-0000-0000-0000-00000000000b')
on conflict do nothing;
insert into rounds (league_id, number, state, started_at) values ((select v from dz where k = 'l2'), 1, 'opening', now() - interval '25 hours');
update discord_outbox set sent_at = now() where sent_at is null;
set role anon;
select test.ok((select count(*) from jsonb_array_elements(bot_take('test-secret-0123456789abcdef') -> 'items') x where x ->> 'kind' = 'reminder') = 2,
  'reminders after 24 hours (alice and bob)');
select test.ok((select count(*) from jsonb_array_elements(bot_take('test-secret-0123456789abcdef') -> 'items') x where x ->> 'kind' = 'reminder') = 0,
  'only once');

reset role;
update site_config set bot_secret = null;
delete from discord_outbox;
