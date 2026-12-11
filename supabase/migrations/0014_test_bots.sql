-- Test bots, so a creator can try a league on their own.
--
-- A bot is a profile that can't sign in (it has an auth.users row with no
-- email or password). The creator adds bots to a league in setup. Bots never
-- open packs or build decks: the round doesn't wait for them. A result
-- reported against a bot is confirmed straight away, and a match between two
-- bots gets a random winner.

alter table public.profiles
  add column is_bot boolean not null default false,
  add column bot_owner uuid references public.profiles (id) on delete cascade;

create function public.is_bot(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_bot from public.profiles where id = p_user), false)
$$;

-- Adds one of the creator's bots that isn't in the league yet, making a new one if needed.
create function public.add_test_player(p_league uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  bot uuid;
  n int;
begin
  if not public.is_league_creator(p_league) then raise exception 'Only the league creator can add test players.'; end if;
  if not public.league_in_setup(p_league) then raise exception 'Test players can only be added before the league starts.'; end if;
  select p.id into bot from public.profiles p
   where p.is_bot and p.bot_owner = auth.uid()
     and not exists (select 1 from public.league_players lp where lp.league_id = p_league and lp.user_id = p.id)
   order by p.display_name limit 1;
  if bot is null then
    select count(*) + 1 into n from public.profiles where is_bot and bot_owner = auth.uid();
    bot := gen_random_uuid();
    insert into auth.users (id, aud, role, raw_user_meta_data, created_at, updated_at)
    values (bot, 'authenticated', 'authenticated', jsonb_build_object('name', 'Test bot ' || n), now(), now());
    update public.profiles
       set is_bot = true, bot_owner = auth.uid(), display_name = 'Test bot ' || n,
           avatar_art = (select art from public.cards where art is not null order by random() limit 1)
     where id = bot;
  end if;
  insert into public.league_players (league_id, user_id) values (p_league, bot);
  return bot;
end $$;

-- Bots never sign in, so they can't be invited.
create or replace function public.search_players(p_league uuid, p_query text)
returns table (id uuid, display_name text, avatar_art text, invited boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_art,
         exists (select 1 from public.league_invites i where i.league_id = p_league and i.user_id = p.id)
    from public.profiles p
   where public.is_league_creator(p_league)
     and not p.is_bot
     and char_length(trim(p_query)) >= 2
     and p.display_name ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
     and not exists (select 1 from public.league_players lp where lp.league_id = p_league and lp.user_id = p.id)
   order by p.display_name
   limit 10
$$;

-- Bots count as done opening and locked, so nobody waits on them.
create or replace function public.round_progress(p_league uuid)
returns table (user_id uuid, opened bigint, allowed int, has_deck boolean, deck_locked boolean)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         case when public.is_bot(lp.user_id) then public.packs_allowed(l.id, lp.user_id, l.current_round)::bigint
              else (select count(*) from public.opened_packs o
                     where o.league_id = l.id and o.user_id = lp.user_id and o.round = l.current_round) end,
         public.packs_allowed(l.id, lp.user_id, l.current_round),
         public.is_bot(lp.user_id) or exists (select 1 from public.decks d where d.league_id = l.id and d.user_id = lp.user_id and d.round = l.current_round),
         public.is_bot(lp.user_id) or exists (select 1 from public.decks d where d.league_id = l.id and d.user_id = lp.user_id
                   and d.round = l.current_round and d.locked_at is not null)
    from public.leagues l join public.league_players lp on lp.league_id = l.id
   where l.id = p_league and public.is_league_member(p_league)
$$;

create or replace function public.finish_opening_when_done() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
begin
  select * into l from public.leagues where id = new.league_id;
  if not exists (
    select 1 from public.league_players lp
     where lp.league_id = new.league_id and not public.is_bot(lp.user_id)
       and (select count(*) from public.opened_packs o
             where o.league_id = new.league_id and o.user_id = lp.user_id and o.round = l.current_round)
           < public.packs_allowed(new.league_id, lp.user_id, l.current_round)) then
    update public.rounds set state = 'building'
     where league_id = new.league_id and number = l.current_round and state = 'opening';
  end if;
  return null;
end $$;


create or replace function public.lock_my_deck(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  st text;
  did uuid;
  everyone uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform 1 from public.league_players where league_id = p_league and user_id = auth.uid();
  if not found then raise exception 'You’re not in this league.'; end if;
  select * into l from public.leagues where id = p_league for update;
  select state into st from public.rounds where league_id = p_league and number = l.current_round;
  if l.status <> 'active' or st not in ('opening', 'building') then
    raise exception 'Decks are already locked for this round.';
  end if;
  select id into did from public.decks where league_id = p_league and user_id = auth.uid() and round = l.current_round;
  if did is null then raise exception 'Save your deck before locking it.'; end if;
  update public.decks set locked_at = now() where id = did and locked_at is null;

  if not exists (
    select 1 from public.league_players lp
     where lp.league_id = p_league and not public.is_bot(lp.user_id)
       and not exists (select 1 from public.decks d
                        where d.league_id = p_league and d.user_id = lp.user_id
                          and d.round = l.current_round and d.locked_at is not null)) then
    update public.rounds set state = 'playing' where league_id = p_league and number = l.current_round;
    select array_agg(user_id) into everyone from public.league_players where league_id = p_league;
    perform public.make_pairings(p_league, l.current_round, everyone,
                                 coalesce((l.settings ->> 'opponentsPerRound')::int, 3), false);
    perform public.finish_round_if_done(p_league);
  end if;
end $$;


-- Two bots: random winner, already confirmed.
create function public.bot_match_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.player_b is not null and public.is_bot(new.player_a) and public.is_bot(new.player_b) then
    new.winner := case when random() < 0.5 then new.player_a else new.player_b end;
    new.games_a := case when new.winner = new.player_a then 1 else 0 end;
    new.games_b := 1 - new.games_a;
    new.reported_by := new.player_a;
    new.reported_at := now();
    new.confirmed := true;
    new.confirmed_by := new.player_b;
    new.confirmed_at := now();
  end if;
  return new;
end $$;
create trigger bot_match_insert before insert on public.matches
  for each row execute function public.bot_match_insert();

-- A human reports against a bot: the bot confirms at once.
create function public.bot_match_confirm() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  them uuid;
begin
  if new.reported_by is null or new.confirmed or new.player_b is null then return new; end if;
  them := case when new.reported_by = new.player_a then new.player_b else new.player_a end;
  if public.is_bot(them) then
    new.confirmed := true;
    new.confirmed_by := them;
    new.confirmed_at := now();
  end if;
  return new;
end $$;
create trigger bot_match_confirm before update on public.matches
  for each row execute function public.bot_match_confirm();

create function public.bot_match_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.confirmed and not old.confirmed and new.confirmed_by is not null and public.is_bot(new.confirmed_by) then
    perform public.finish_round_if_done(new.league_id);
  end if;
  return null;
end $$;
create trigger bot_match_after after update on public.matches
  for each row execute function public.bot_match_after();

revoke execute on function
  public.is_bot(uuid), public.add_test_player(uuid), public.search_players(uuid, text),
  public.round_progress(uuid), public.lock_my_deck(uuid),
  public.bot_match_insert(), public.bot_match_confirm(), public.bot_match_after()
from public, anon;
grant execute on function
  public.is_bot(uuid), public.add_test_player(uuid), public.search_players(uuid, text),
  public.round_progress(uuid), public.lock_my_deck(uuid)
to authenticated;
