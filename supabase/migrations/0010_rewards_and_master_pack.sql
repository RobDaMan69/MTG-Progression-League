-- Round rewards and the Master Pack.
--
-- Rewards (league settings, rewards.unbeatenPacks / rewards.winlessCrafts, 0 = off):
--   * Win every match you played in a round (x-0): extra packs next round.
--   * Lose every match you played in a round (0-x): crafts next round. A craft
--     is any rare or mythic from the card list of a pack you've opened that
--     round, added to your collection. Use it before you lock your deck.
--   Byes don't count either way. Playoff rounds give no rewards.
--
-- Master Pack: one per pack designer. Its card list is every card from all
-- their other packs, one copy each, kept in step whenever a pack is saved or
-- deleted. Its name, size, odds and art can be edited like any other pack.

-- ------------------------------------------------------------- rewards
alter table public.round_bonus add column reasons text[] not null default '{}';

create table public.crafts (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The round it can be used in, and the round that earned it.
  round int not null,
  earned_in int not null,
  -- Filled in once used.
  card_name text references public.cards (name) on update cascade,
  league_pack_id uuid references public.league_packs (id) on delete set null,
  pull_id bigint references public.pulls (id) on delete set null,
  crafted_at timestamptz
);
create index on public.crafts (league_id, user_id, round);

alter table public.pulls add column crafted boolean not null default false;

-- Each player's record in one round, from confirmed non-bye matches.
create function public.round_records(p_league uuid, p_round int)
returns table (user_id uuid, wins int, losses int, played int)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         count(*) filter (where m.winner = lp.user_id)::int,
         count(*) filter (where m.winner is not null and m.winner <> lp.user_id)::int,
         count(m.id)::int
    from public.league_players lp
    left join public.matches m
      on m.league_id = lp.league_id and m.round = p_round and m.confirmed and m.player_b is not null
     and lp.user_id in (m.player_a, m.player_b)
   where lp.league_id = p_league
   group by lp.user_id
$$;

-- Hand out next round's rewards (called once, when the next round starts).
create function public.grant_round_rewards(p_league uuid, p_from int, p_to int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb;
  extra int;
  craft_n int;
begin
  select settings into s from public.leagues where id = p_league;
  extra := coalesce((s -> 'rewards' ->> 'unbeatenPacks')::int, 1);
  craft_n := coalesce((s -> 'rewards' ->> 'winlessCrafts')::int, 1);
  if extra > 0 then
    insert into public.round_bonus (league_id, user_id, round, packs, reasons)
    select p_league, r.user_id, p_to, extra, array['unbeaten']
      from public.round_records(p_league, p_from) r
     where r.played > 0 and r.wins = r.played
    on conflict (league_id, user_id, round)
      do update set packs = public.round_bonus.packs + excluded.packs,
                    reasons = public.round_bonus.reasons || excluded.reasons;
  end if;
  if craft_n > 0 then
    insert into public.crafts (league_id, user_id, round, earned_in)
    select p_league, r.user_id, p_to, p_from
      from public.round_records(p_league, p_from) r, generate_series(1, craft_n)
     where r.played > 0 and r.losses = r.played;
  end if;
end $$;

-- Use one of your crafts: a rare or mythic from a pack you opened this round.
create function public.craft_card(p_league uuid, p_pack uuid, p_card text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  st text;
  cid uuid;
  op uuid;
  rar text;
  pid bigint;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform 1 from public.league_players where league_id = p_league and user_id = auth.uid() for update;
  if not found then raise exception 'You’re not in this league.'; end if;
  select * into l from public.leagues where id = p_league;
  select state into st from public.rounds where league_id = p_league and number = l.current_round;
  if l.status <> 'active' or st not in ('opening', 'building') then
    raise exception 'Crafting is closed for this round.';
  end if;
  if exists (select 1 from public.decks where league_id = p_league and user_id = auth.uid()
               and round = l.current_round and locked_at is not null) then
    raise exception 'Your deck is locked, so crafting is closed for this round.';
  end if;
  select id into cid from public.crafts
   where league_id = p_league and user_id = auth.uid() and round = l.current_round and card_name is null
   order by id limit 1;
  if cid is null then raise exception 'You have no crafts left this round.'; end if;
  select id into op from public.opened_packs
   where league_id = p_league and user_id = auth.uid() and round = l.current_round and league_pack_id = p_pack
   order by opened_at desc limit 1;
  if op is null then raise exception 'Open that pack this round first, then craft from it.'; end if;
  select rarity into rar from public.league_pack_cards where league_pack_id = p_pack and card_name = p_card;
  if rar is null then raise exception 'That card isn’t in that pack.'; end if;
  if rar not in ('rare', 'mythic') then raise exception 'You can only craft a rare or mythic.'; end if;

  insert into public.pulls (opened_pack_id, league_id, user_id, round, card_name, rarity, position, crafted)
  values (op, p_league, auth.uid(), l.current_round, p_card, rar,
          (select coalesce(max(position), 0) + 1 from public.pulls where opened_pack_id = op), true)
  returning id into pid;
  update public.crafts set card_name = p_card, league_pack_id = p_pack, pull_id = pid, crafted_at = now() where id = cid;
  return pid;
end $$;

-- The round flow, with rewards added when a new round starts.
create or replace function public.finish_round_if_done(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  rd public.rounds;
  target int;
  top_wins int;
  top uuid[];
  rule text;
  behind int;
  bonus int;
  nxt int;
begin
  select * into l from public.leagues where id = p_league for update;
  if l.status <> 'active' then return; end if;
  select * into rd from public.rounds where league_id = p_league and number = l.current_round;
  if rd.state is distinct from 'playing' then return; end if;
  if exists (select 1 from public.matches where league_id = p_league and round = rd.number and not confirmed) then
    return;
  end if;
  update public.rounds set state = 'complete' where league_id = p_league and number = rd.number;

  if rd.kind = 'playoff' then
    with w as (
      select x as user_id, (select count(*) from public.matches m
                             where m.league_id = p_league and m.round = rd.number and m.winner = x) as n
        from (select player_a x from public.matches where league_id = p_league and round = rd.number
              union select player_b from public.matches where league_id = p_league and round = rd.number) s
       where x is not null)
    select array_agg(user_id order by user_id) into top from w where n = (select max(n) from w);
    if array_length(top, 1) = 1 then
      perform public.finish_league(p_league, top);
    else
      perform public.start_playoff(p_league, top);
    end if;
    return;
  end if;

  create temp table if not exists _st (user_id uuid primary key, wins int, losses int) on commit drop;
  truncate _st;
  insert into _st select s.user_id, s.wins, s.losses from public.league_standings(p_league) s;
  target := coalesce((l.settings ->> 'winsToWin')::int, 10);
  select max(wins) into top_wins from _st;

  if top_wins >= target then
    select array_agg(user_id order by user_id) into top from _st where wins = top_wins;
    rule := coalesce(l.settings ->> 'tiebreak', 'head_to_head');
    if array_length(top, 1) > 1 and rule = 'fewest_losses' then
      select array_agg(user_id order by user_id) into top from _st
       where user_id = any (top) and losses = (select min(losses) from _st where user_id = any (top));
    elsif array_length(top, 1) > 1 and rule = 'head_to_head' then
      with h as (
        select t as user_id, (select count(*) from public.matches m
                               join public.rounds r on r.league_id = m.league_id and r.number = m.round and r.kind = 'normal'
                              where m.league_id = p_league and m.confirmed and m.winner = t
                                and m.player_b is not null
                                and m.player_a = any (top) and m.player_b = any (top)) as n
          from unnest(top) t)
      select array_agg(user_id order by user_id) into top from h where n = (select max(n) from h);
    end if;
    if array_length(top, 1) = 1 or rule = 'shared' then
      perform public.finish_league(p_league, top);
    else
      perform public.start_playoff(p_league, top);
    end if;
    return;
  end if;

  nxt := rd.number + 1;
  update public.leagues set current_round = nxt where id = p_league;
  insert into public.rounds (league_id, number, state) values (p_league, nxt, 'opening');
  if coalesce((l.settings -> 'catchUp' ->> 'enabled')::boolean, false) then
    behind := coalesce((l.settings -> 'catchUp' ->> 'behindBy')::int, 3);
    bonus := coalesce((l.settings -> 'catchUp' ->> 'packs')::int, 1);
    insert into public.round_bonus (league_id, user_id, round, packs, reasons)
    select p_league, user_id, nxt, bonus, array['catch_up'] from _st where wins <= top_wins - behind;
  end if;
  perform public.grant_round_rewards(p_league, rd.number, nxt);
end $$;

-- ------------------------------------------------------------ master pack
alter table public.pack_types add column is_master boolean not null default false;
create unique index one_master_pack on public.pack_types (owner_id) where is_master;

-- Rebuild an owner's Master Pack from all their other packs. A card in more
-- than one pack takes its rarity from the pack made first.
create function public.sync_master_pack(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid;
begin
  select id into mid from public.pack_types where owner_id = p_owner and is_master;
  if mid is null then return; end if;
  delete from public.pack_type_cards where pack_type_id = mid;
  insert into public.pack_type_cards (pack_type_id, card_name, rarity, position)
  select mid, card_name, rarity, row_number() over (order by pos_pack, pos_card, card_name)
    from (select distinct on (c.card_name) c.card_name, c.rarity, pt.position pos_pack, c.position pos_card
            from public.pack_type_cards c join public.pack_types pt on pt.id = c.pack_type_id
           where pt.owner_id = p_owner and not pt.is_master
           order by c.card_name, pt.position, pt.created_at, c.position) x;
end $$;

-- Make your Master Pack (once).
create function public.create_master_pack() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select id into mid from public.pack_types where owner_id = auth.uid() and is_master;
  if mid is not null then return mid; end if;
  insert into public.pack_types (owner_id, name, size, odds, is_master, position)
  values (auth.uid(), 'Master Pack', 15,
          '{"common":{"g":10,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2}}',
          true, -1)
  returning id into mid;
  perform public.sync_master_pack(auth.uid());
  return mid;
end $$;

-- Saving: a Master Pack's own card list is ignored; saving any pack refreshes it.
create or replace function public.save_pack_type(p_id uuid, p_pack jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
  master boolean := false;
begin
  if pid is null then
    insert into public.pack_types (name, size, odds, cover_art, cover_artist, position)
    values (p_pack ->> 'name', (p_pack ->> 'size')::int, p_pack -> 'odds',
            p_pack -> 'cover' ->> 'art', p_pack -> 'cover' ->> 'artist',
            coalesce((select max(position) + 1 from public.pack_types where owner_id = auth.uid()), 0))
    returning id into pid;
  else
    update public.pack_types
       set name = p_pack ->> 'name', size = (p_pack ->> 'size')::int, odds = p_pack -> 'odds',
           cover_art = p_pack -> 'cover' ->> 'art', cover_artist = p_pack -> 'cover' ->> 'artist'
     where id = pid and owner_id = auth.uid()
    returning is_master into master;
    if not found then raise exception 'You can''t edit this pack.'; end if;
  end if;

  if not master then
    insert into public.cards (name, img)
    select distinct on (c.name) c.name, c.img
    from jsonb_to_recordset(coalesce(p_pack -> 'cards', '[]')) as c(name text, img text)
    on conflict do nothing;

    delete from public.pack_type_cards where pack_type_id = pid;
    insert into public.pack_type_cards (pack_type_id, card_name, rarity, position)
    select distinct on (c.name) pid, c.name, c.rarity, c.n
    from rows from (jsonb_to_recordset(coalesce(p_pack -> 'cards', '[]')) as (name text, rarity text))
         with ordinality as c(name, rarity, n)
    order by c.name, c.n;
  end if;
  perform public.sync_master_pack(auth.uid());
  return pid;
end $$;

-- Deleting a pack takes its cards out of the Master Pack too.
create function public.master_pack_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not old.is_master then perform public.sync_master_pack(old.owner_id); end if;
  return null;
end $$;
create trigger master_pack_after_delete after delete on public.pack_types
  for each row execute function public.master_pack_after_delete();

-- ------------------------------------------------------------- access
alter table public.crafts enable row level security;
create policy "see your own crafts" on public.crafts
  for select to authenticated using (user_id = auth.uid());
grant select on public.crafts to authenticated;

revoke execute on function
  public.round_records(uuid, int), public.grant_round_rewards(uuid, int, int),
  public.sync_master_pack(uuid), public.master_pack_after_delete(),
  public.craft_card(uuid, uuid, text), public.create_master_pack()
from public, anon;
grant execute on function public.craft_card(uuid, uuid, text), public.create_master_pack() to authenticated;
-- save_pack_type runs as the caller. Rebuilding a Master Pack is harmless: it
-- only ever copies that owner's own packs.
grant execute on function public.sync_master_pack(uuid) to authenticated;
