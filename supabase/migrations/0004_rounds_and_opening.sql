-- Step 3: starting a league, rounds, opening packs on the server, collections.
-- Players never write pulls themselves: open_pack() checks, rolls and saves
-- everything in one transaction, and a repeated request returns the same pack.

-- ------------------------------------------------------------ league state
alter table public.leagues add column current_round int not null default 0;

-- More card data, for collection filters. Filled in from Scryfall when needed.
alter table public.cards
  add column type_line text,
  add column mana_cost text,
  add column cmc numeric,
  add column colors text[];

-- Round states: opening -> building -> playing -> complete.
create table public.rounds (
  league_id uuid not null references public.leagues (id) on delete cascade,
  number int not null check (number >= 1),
  state text not null default 'opening' check (state in ('opening', 'building', 'playing', 'complete')),
  started_at timestamptz not null default now(),
  primary key (league_id, number)
);

-- The league's own copy of each chosen pack, taken when it starts, so later
-- edits to the creator's packs don't change a league in progress.
create table public.league_packs (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  source_id uuid references public.pack_types (id) on delete set null,
  name text not null,
  size int not null check (size between 1 and 100),
  odds jsonb not null check (public.valid_odds(odds)),
  cover_art text,
  cover_artist text,
  position int not null default 0
);
create index on public.league_packs (league_id);

create table public.league_pack_cards (
  league_pack_id uuid not null references public.league_packs (id) on delete cascade,
  card_name text not null references public.cards (name) on update cascade,
  rarity text not null check (rarity in ('common', 'uncommon', 'rare', 'mythic')),
  position int not null default 0,
  primary key (league_pack_id, card_name)
);

create table public.opened_packs (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null,
  league_pack_id uuid not null references public.league_packs (id) on delete cascade,
  -- Chosen by the browser for each click: repeating it returns the same pack.
  request_id uuid not null,
  opened_at timestamptz not null default now(),
  unique (league_id, user_id, request_id)
);
create index on public.opened_packs (league_id, user_id, round);

create table public.pulls (
  id bigint generated always as identity primary key,
  opened_pack_id uuid not null references public.opened_packs (id) on delete cascade,
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null,
  card_name text not null references public.cards (name) on update cascade,
  rarity text not null check (rarity in ('common', 'uncommon', 'rare', 'mythic')),
  position int not null
);
create index on public.pulls (league_id, user_id);

-- ------------------------------------------------------------------ rules
-- Packs each player opens in a round: packsByRound, the last number repeating.
create function public.packs_for_round(settings jsonb, round int) returns int
language sql immutable set search_path = '' as $$
  select coalesce(
    (settings -> 'packsByRound' ->> (least(round, jsonb_array_length(settings -> 'packsByRound')) - 1))::int,
    case when round = 1 then 6 else 3 end)
$$;

/*
  The pack roller (same rules as lib/roll.ts):
  1. For each rarity, common to mythic, draw its guaranteed count first.
  2. Fill the remaining slots: pick a rarity in proportion to the weights,
     then a random card of that rarity.
  3. No card twice. A rarity with no cards left (or weight 0) is skipped and
     the odds renormalize. Returns fewer than `size` only if the pool runs out.
  Input: the card pool's rarities. Output: the chosen indexes, in order.
*/
create function public.roll_indexes(rars text[], size int, odds jsonb) returns int[]
language plpgsql volatile set search_path = '' as $$
declare
  order_ text[] := array['common', 'uncommon', 'rare', 'mythic'];
  n int := coalesce(array_length(rars, 1), 0);
  taken boolean[] := array_fill(false, array[greatest(n, 1)]);
  out_ int[] := '{}';
  r text;
  g int;
  w numeric;
  total numeric;
  x numeric;
  live text[];
  chosen text;
  idx int;
begin
  foreach r in array order_ loop
    g := floor(greatest(0, coalesce((odds -> r ->> 'g')::numeric, 0)));
    for k in 1 .. g loop
      exit when coalesce(array_length(out_, 1), 0) >= size;
      select i into idx from generate_subscripts(rars, 1) i
       where rars[i] = r and not taken[i] order by random() limit 1;
      exit when idx is null;
      taken[idx] := true;
      out_ := out_ || idx;
    end loop;
  end loop;

  while coalesce(array_length(out_, 1), 0) < size loop
    live := '{}';
    total := 0;
    foreach r in array order_ loop
      w := greatest(0, coalesce((odds -> r ->> 'w')::numeric, 0));
      if w > 0 and exists (select 1 from generate_subscripts(rars, 1) i where rars[i] = r and not taken[i]) then
        live := live || r;
        total := total + w;
      end if;
    end loop;
    exit when total = 0;
    x := random() * total;
    chosen := live[array_length(live, 1)];
    foreach r in array live loop
      x := x - greatest(0, coalesce((odds -> r ->> 'w')::numeric, 0));
      if x < 0 then chosen := r; exit; end if;
    end loop;
    select i into idx from generate_subscripts(rars, 1) i
     where rars[i] = chosen and not taken[i] order by random() limit 1;
    taken[idx] := true;
    out_ := out_ || idx;
  end loop;
  return out_;
end $$;

-- Who may see a player's pulls from a given round.
create function public.can_see_pulls(p_league uuid, p_user uuid, p_round int) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or (public.is_league_member(p_league) and exists (
    select 1 from public.leagues l
    left join public.rounds r on r.league_id = l.id and r.number = p_round
    where l.id = p_league and (
      l.status = 'complete'
      or coalesce(l.settings ->> 'visibility', 'after_lock') = 'always'
      or (coalesce(l.settings ->> 'visibility', 'after_lock') = 'after_lock' and r.state in ('playing', 'complete')))))
$$;

-- --------------------------------------------------------------- actions
-- The creator starts the league: checks, copies the chosen packs, opens round 1.
create function public.start_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  players int;
  lo int;
  hi int;
  empty_pack text;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then
    raise exception 'Only the league creator can start the league.';
  end if;
  if l.status <> 'setup' then raise exception 'This league has already started.'; end if;

  select count(*) into players from public.league_players where league_id = p_league;
  lo := coalesce((l.settings ->> 'minPlayers')::int, 2);
  hi := coalesce((l.settings ->> 'maxPlayers')::int, 1000);
  if players < lo then raise exception 'At least % players are needed to start. % have joined.', lo, players; end if;
  if players > hi then raise exception 'Too many players: at most % are allowed.', hi; end if;
  if not exists (select 1 from public.league_pack_types where league_id = p_league) then
    raise exception 'Choose at least one pack on the Packs tab first.';
  end if;
  select pt.name into empty_pack
    from public.league_pack_types lpt join public.pack_types pt on pt.id = lpt.pack_type_id
   where lpt.league_id = p_league
     and not exists (select 1 from public.pack_type_cards c where c.pack_type_id = pt.id)
   limit 1;
  if empty_pack is not null then raise exception 'The pack “%” has no cards yet.', empty_pack; end if;

  insert into public.league_packs (league_id, source_id, name, size, odds, cover_art, cover_artist, position)
  select p_league, pt.id, pt.name, pt.size, pt.odds, pt.cover_art, pt.cover_artist,
         row_number() over (order by lpt.added_at)
    from public.league_pack_types lpt join public.pack_types pt on pt.id = lpt.pack_type_id
   where lpt.league_id = p_league;

  insert into public.league_pack_cards (league_pack_id, card_name, rarity, position)
  select lp.id, c.card_name, c.rarity, c.position
    from public.league_packs lp join public.pack_type_cards c on c.pack_type_id = lp.source_id
   where lp.league_id = p_league;

  update public.leagues set status = 'active', started_at = now(), current_round = 1 where id = p_league;
  insert into public.rounds (league_id, number, state) values (p_league, 1, 'opening');
end $$;

-- Open one pack. Checks the round, the player's allowance and the pack-choice
-- rule, rolls, and saves the pulls. Repeating a request_id returns the same pack.
create function public.open_pack(p_league uuid, p_pack uuid, p_request uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  round_state text;
  allowed int;
  used int;
  per_type int;
  opened uuid;
  lp public.league_packs;
  names text[];
  rars text[];
  picks int[];
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  -- One open at a time per player, so allowances can't be overspent.
  perform 1 from public.league_players where league_id = p_league and user_id = auth.uid() for update;
  if not found then raise exception 'You’re not in this league.'; end if;

  select id into opened from public.opened_packs
   where league_id = p_league and user_id = auth.uid() and request_id = p_request;
  if found then return opened; end if;

  select * into l from public.leagues where id = p_league;
  if l.status <> 'active' then raise exception 'This league isn’t running.'; end if;
  select state into round_state from public.rounds where league_id = p_league and number = l.current_round;
  if round_state is distinct from 'opening' then raise exception 'Pack opening is closed for this round.'; end if;

  select * into lp from public.league_packs where id = p_pack and league_id = p_league;
  if not found then raise exception 'That pack isn’t part of this league.'; end if;

  allowed := public.packs_for_round(l.settings, l.current_round);
  select count(*) into used from public.opened_packs
   where league_id = p_league and user_id = auth.uid() and round = l.current_round;
  if used >= allowed then raise exception 'You’ve opened all your packs for this round.'; end if;

  if l.settings ->> 'packChoice' = 'limited' then
    per_type := coalesce((l.settings ->> 'maxPerPackType')::int, 2);
    if (select count(*) from public.opened_packs
         where league_id = p_league and user_id = auth.uid() and round = l.current_round and league_pack_id = p_pack) >= per_type then
      raise exception 'You can open at most % of “%” per round.', per_type, lp.name;
    end if;
  end if;

  insert into public.opened_packs (league_id, user_id, round, league_pack_id, request_id)
  values (p_league, auth.uid(), l.current_round, p_pack, p_request)
  returning id into opened;

  select array_agg(card_name order by position, card_name), array_agg(rarity order by position, card_name)
    into names, rars
    from public.league_pack_cards where league_pack_id = p_pack;
  picks := public.roll_indexes(coalesce(rars, '{}'), lp.size, lp.odds);

  insert into public.pulls (opened_pack_id, league_id, user_id, round, card_name, rarity, position)
  select opened, p_league, auth.uid(), l.current_round, names[picks[k]], rars[picks[k]], k
    from generate_subscripts(picks, 1) k;
  return opened;
end $$;

-- Everyone's progress this round (counts only, no cards).
create function public.round_progress(p_league uuid)
returns table (user_id uuid, opened bigint, allowed int)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         (select count(*) from public.opened_packs o
           where o.league_id = l.id and o.user_id = lp.user_id and o.round = l.current_round),
         public.packs_for_round(l.settings, l.current_round)
    from public.leagues l join public.league_players lp on lp.league_id = l.id
   where l.id = p_league and public.is_league_member(p_league)
$$;

-- --------------------------------------------------------------- policies
alter table public.rounds enable row level security;
alter table public.league_packs enable row level security;
alter table public.league_pack_cards enable row level security;
alter table public.opened_packs enable row level security;
alter table public.pulls enable row level security;

create policy "members see rounds" on public.rounds
  for select to authenticated using (public.is_league_member(league_id));
create policy "members see the league's packs" on public.league_packs
  for select to authenticated using (public.is_league_member(league_id));
create policy "members see the league's pack cards" on public.league_pack_cards
  for select to authenticated using (exists (
    select 1 from public.league_packs lp where lp.id = league_pack_id and public.is_league_member(lp.league_id)));
create policy "see opened packs you're allowed to" on public.opened_packs
  for select to authenticated using (public.can_see_pulls(league_id, user_id, round));
create policy "see pulls you're allowed to" on public.pulls
  for select to authenticated using (public.can_see_pulls(league_id, user_id, round));

-- Read access only: every write goes through the functions above.
grant select on public.rounds, public.league_packs, public.league_pack_cards,
  public.opened_packs, public.pulls to authenticated;

revoke execute on function public.packs_for_round(jsonb, int), public.roll_indexes(text[], int, jsonb),
  public.can_see_pulls(uuid, uuid, int), public.start_league(uuid), public.open_pack(uuid, uuid, uuid),
  public.round_progress(uuid) from public, anon;
grant execute on function public.can_see_pulls(uuid, uuid, int), public.start_league(uuid),
  public.open_pack(uuid, uuid, uuid), public.round_progress(uuid) to authenticated;
