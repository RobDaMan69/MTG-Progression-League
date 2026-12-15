-- The Discord bot.
--
-- The site sends players Discord messages (to players who signed in with
-- Discord) and takes match reports from Discord. Nothing here holds the bot's
-- token: that lives only in Vercel. The site and the database share one secret,
-- site_config.bot_secret, which only the SQL Editor can read; every bot_*
-- function below does nothing without it.
--
--   1. discord_outbox: messages waiting to go out. Filled by triggers when a
--      round starts (round_start), when pairings are made (pairings), when
--      someone reports a match (confirm, to the opponent), and 24 hours into a
--      round for players who haven't locked their deck (reminder).
--   2. bot_take: the site picks up waiting messages (with each player's
--      Discord id and what the message needs) and sends them.
--   3. bot_matches / bot_report / bot_confirm: /report and the buttons in
--      Discord, acting as the player whose Discord account clicked.
--   4. Every 10 minutes the database asks the site to send what's waiting
--      (pg_cron + pg_net), so the 24-hour reminder goes out on time.
--
-- After running this, make the secret (in the SQL Editor):
--   update public.site_config set bot_secret = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
--   select bot_secret from public.site_config;
-- and paste it into Vercel as BOT_SECRET.

alter table public.site_config add column if not exists bot_secret text;
alter table public.site_config add column if not exists site_url text;
alter table public.site_config add column if not exists bot_setup int not null default 0;
update public.site_config set site_url = 'https://mtg-progression-league.vercel.app' where site_url is null;

create table if not exists public.discord_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  league_id uuid not null references public.leagues (id) on delete cascade,
  round int not null,
  kind text not null check (kind in ('round_start', 'pairings', 'reminder', 'confirm')),
  match_id uuid,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  -- One reminder per player per round.
  unique nulls not distinct (user_id, league_id, round, kind, match_id)
);
create index if not exists discord_outbox_waiting on public.discord_outbox (created_at) where sent_at is null;
alter table public.discord_outbox enable row level security;
revoke all on public.discord_outbox from anon, authenticated;

create or replace function public.bot_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 20 and p_secret = (select bot_secret from public.site_config), false)
$$;

-- A player's Discord account id, if they signed in with Discord.
create or replace function public.discord_id_of(u uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(i.identity_data ->> 'provider_id', i.identity_data ->> 'sub', i.provider_id)
    from auth.identities i where i.user_id = u and i.provider = 'discord'
   limit 1
$$;

create or replace function public.user_of_discord(d text) returns uuid
language sql stable security definer set search_path = '' as $$
  select i.user_id from auth.identities i
   where i.provider = 'discord' and d in (i.provider_id, i.identity_data ->> 'sub', i.identity_data ->> 'provider_id')
   limit 1
$$;

-- ------------------------------------------------------------ 1. triggers
create or replace function public.discord_on_round() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.discord_outbox (user_id, league_id, round, kind)
    select lp.user_id, new.league_id, new.number, 'round_start'
      from public.league_players lp
     where lp.league_id = new.league_id and not public.is_bot(lp.user_id)
    on conflict do nothing;
  elsif new.state = 'playing' and old.state is distinct from 'playing' then
    insert into public.discord_outbox (user_id, league_id, round, kind)
    select distinct p, new.league_id, new.number, 'pairings'
      from public.matches m, unnest(array[m.player_a, m.player_b]) p
     where m.league_id = new.league_id and m.round = new.number and p is not null and not public.is_bot(p)
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists discord_on_round on public.rounds;
create trigger discord_on_round after insert or update of state on public.rounds
  for each row execute function public.discord_on_round();

create or replace function public.discord_on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  them uuid;
begin
  if new.reported_by is not null and not new.confirmed and new.player_b is not null
     and (old.reported_by is distinct from new.reported_by or old.reported_at is distinct from new.reported_at) then
    them := case when new.reported_by = new.player_a then new.player_b else new.player_a end;
    if not public.is_bot(them) then
      -- A new report replaces an unsent one.
      delete from public.discord_outbox where match_id = new.id and kind = 'confirm' and sent_at is null;
      insert into public.discord_outbox (user_id, league_id, round, kind, match_id)
      values (them, new.league_id, new.round, 'confirm', new.id)
      on conflict (user_id, league_id, round, kind, match_id)
      do update set sent_at = null, created_at = now();
    end if;
  end if;
  return new;
end $$;
drop trigger if exists discord_on_report on public.matches;
create trigger discord_on_report after update of reported_by, reported_at on public.matches
  for each row execute function public.discord_on_report();

revoke execute on function public.discord_on_round(), public.discord_on_report(),
  public.discord_id_of(uuid), public.user_of_discord(text) from public, anon, authenticated;

-- One player's open matches this round, as the bot shows them.
create or replace function public.bot_match_rows(u uuid, p_league uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id,
           'league', l.name,
           'leagueId', l.id,
           'round', m.round,
           'bo3', coalesce(l.settings ->> 'matchFormat', 'bo1') = 'bo3',
           'opponent', (select display_name from public.profiles where id = case when m.player_a = u then m.player_b else m.player_a end),
           'reportedByMe', m.reported_by = u,
           'reportedByThem', m.reported_by is not null and m.reported_by <> u,
           'confirmed', m.confirmed,
           'result', case when m.reported_by is null then null
                          when m.winner is null then 'draw' when m.winner = u then 'win' else 'loss' end,
           'mine', case when m.player_a = u then m.games_a else m.games_b end,
           'theirs', case when m.player_a = u then m.games_b else m.games_a end
         ) order by l.name, m.slot), '[]')
    from public.matches m
    join public.leagues l on l.id = m.league_id
    join public.rounds r on r.league_id = m.league_id and r.number = m.round
   where u in (m.player_a, m.player_b) and m.player_b is not null
     and l.status = 'active' and m.round = l.current_round and r.state = 'playing'
     and (p_league is null or m.league_id = p_league)
$$;
revoke execute on function public.bot_match_rows(uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------ 2. sending
create or replace function public.bot_take(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  items jsonb;
begin
  if not public.bot_ok(p_secret) then raise exception 'Not allowed.'; end if;

  -- 24 hours into a round: players who haven't locked their deck yet.
  insert into public.discord_outbox (user_id, league_id, round, kind)
  select lp.user_id, r.league_id, r.number, 'reminder'
    from public.rounds r
    join public.leagues l on l.id = r.league_id and l.status = 'active' and l.current_round = r.number
    join public.league_players lp on lp.league_id = r.league_id
   where r.state in ('opening', 'building') and r.started_at < now() - interval '24 hours'
     and not public.is_bot(lp.user_id)
     and not exists (select 1 from public.decks d where d.league_id = r.league_id and d.user_id = lp.user_id
                        and d.round = r.number and d.locked_at is not null)
  on conflict do nothing;

  -- Nothing older than 3 days goes out, and a message is taken only once.
  with picked as (
    select o.* from public.discord_outbox o
     where o.sent_at is null and o.created_at > now() - interval '3 days'
     order by o.id
     limit 50
     for update skip locked
  ), marked as (
    update public.discord_outbox o set sent_at = now() from picked where o.id = picked.id returning o.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id,
           'kind', m.kind,
           'discord', public.discord_id_of(m.user_id),
           'name', (select display_name from public.profiles where id = m.user_id),
           'leagueId', m.league_id,
           'league', l.name,
           'round', m.round,
           'packs', public.packs_allowed(m.league_id, m.user_id, m.round),
           'bonus', coalesce((select b.packs from public.round_bonus b
                               where b.league_id = m.league_id and b.user_id = m.user_id and b.round = m.round), 0),
           'crafts', (select count(*) from public.crafts c
                       where c.league_id = m.league_id and c.user_id = m.user_id and c.round = m.round and c.card_name is null),
           'matches', case when m.kind in ('pairings', 'confirm') then public.bot_match_rows(m.user_id, m.league_id) end,
           'matchId', m.match_id
         ) order by m.id), '[]')
    into items
    from marked m join public.leagues l on l.id = m.league_id;

  -- Messages for players without Discord were taken too: they just don't go anywhere.
  return jsonb_build_object(
    'setup', (select bot_setup from public.site_config),
    'site', (select site_url from public.site_config),
    'items', coalesce((select jsonb_agg(x) from jsonb_array_elements(items) x where x ->> 'discord' is not null), '[]'));
end $$;

create or replace function public.bot_set_setup(p_secret text, p_version int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.bot_ok(p_secret) then raise exception 'Not allowed.'; end if;
  update public.site_config set bot_setup = p_version;
end $$;

-- ------------------------------------------------------------ 3. reporting from Discord
-- Runs the site's own report/confirm as the player, so the same rules apply.
create or replace function public.bot_act_as(p_secret text, p_discord text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  u uuid;
begin
  if not public.bot_ok(p_secret) then raise exception 'Not allowed.'; end if;
  u := public.user_of_discord(p_discord);
  if u is null then raise exception 'Sign in to the league site with this Discord account first.'; end if;
  perform set_config('request.jwt.claim.sub', u::text, true);
  return u;
end $$;
revoke execute on function public.bot_act_as(text, text) from public, anon, authenticated;

create or replace function public.bot_matches(p_secret text, p_discord text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.bot_act_as(p_secret, p_discord);
begin
  return jsonb_build_object('site', (select site_url from public.site_config), 'matches', public.bot_match_rows(u));
end $$;

create or replace function public.bot_report(p_secret text, p_discord text, p_match uuid, p_outcome text,
                                             p_my_games int default null, p_their_games int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.bot_act_as(p_secret, p_discord);
begin
  perform public.report_result(p_match, p_outcome, p_my_games, p_their_games);
  return public.bot_match_rows(u);
end $$;

create or replace function public.bot_confirm(p_secret text, p_discord text, p_match uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.bot_act_as(p_secret, p_discord);
begin
  perform public.confirm_result(p_match);
  return public.bot_match_rows(u);
end $$;

revoke execute on function public.bot_ok(text), public.bot_take(text), public.bot_set_setup(text, int),
  public.bot_matches(text, text), public.bot_report(text, text, uuid, text, int, int), public.bot_confirm(text, text, uuid)
  from public;
grant execute on function public.bot_ok(text), public.bot_take(text), public.bot_set_setup(text, int),
  public.bot_matches(text, text), public.bot_report(text, text, uuid, text, int, int), public.bot_confirm(text, text, uuid)
  to anon, authenticated;

-- ------------------------------------------------------------ 4. every 10 minutes
do $do$
begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'discord-tick';
  perform cron.schedule('discord-tick', '*/10 * * * *', $job$
    select net.http_post(
      url := s.site_url || '/api/discord/tick',
      headers := jsonb_build_object('content-type', 'application/json', 'x-bot-secret', s.bot_secret),
      body := '{}'::jsonb)
      from public.site_config s
     where s.bot_secret is not null and s.site_url is not null
  $job$);
exception when others then
  raise notice 'Scheduling skipped (%): reminders then go out when someone uses the site.', sqlerrm;
end
$do$;

select case when exists (select 1 from pg_extension where extname = 'pg_cron')
            then 'Discord bot ready: now make the secret (see the top of this file).'
            else 'Discord bot ready, but pg_cron is off: turn on pg_cron and pg_net under Database, Extensions, then run this file again.' end as status;
