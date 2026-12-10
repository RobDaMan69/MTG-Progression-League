-- Step 4: deck building, validation and locking.
-- Round flow: opening -> building (when everyone has opened their packs, or the
-- creator closes opening) -> playing (when the creator locks decks).

-- Basic lands, oldest printings, so free basics always exist in the card cache.
insert into public.cards (name, img, art, artist, type_line, mana_cost, cmc, colors) values
  ('Plains', 'https://cards.scryfall.io/normal/front/b/1/b1623d57-4729-4796-b3f7-f1837a05c6ed.jpg?1783948658', 'https://cards.scryfall.io/art_crop/front/b/1/b1623d57-4729-4796-b3f7-f1837a05c6ed.jpg?1783948658', 'Jesper Myrfors', 'Basic Land — Plains', '', 0, '{}'),
  ('Island', 'https://cards.scryfall.io/normal/front/9/0/90a57c0e-fa61-45ef-955d-d296403967d5.jpg?1783948658', 'https://cards.scryfall.io/art_crop/front/9/0/90a57c0e-fa61-45ef-955d-d296403967d5.jpg?1783948658', 'Mark Poole', 'Basic Land — Island', '', 0, '{}'),
  ('Swamp', 'https://cards.scryfall.io/normal/front/6/1/6176936d-72e2-4205-8871-4c5a4f1cb2d8.jpg?1783948657', 'https://cards.scryfall.io/art_crop/front/6/1/6176936d-72e2-4205-8871-4c5a4f1cb2d8.jpg?1783948657', 'Dan Frazier', 'Basic Land — Swamp', '', 0, '{}'),
  ('Mountain', 'https://cards.scryfall.io/normal/front/e/a/eace2c85-976c-425e-9800-5a6ccbd91b56.jpg?1783948657', 'https://cards.scryfall.io/art_crop/front/e/a/eace2c85-976c-425e-9800-5a6ccbd91b56.jpg?1783948657', 'Douglas Shuler', 'Basic Land — Mountain', '', 0, '{}'),
  ('Forest', 'https://cards.scryfall.io/normal/front/6/f/6f1c8cb0-38eb-408b-94e8-16db83999b3b.jpg?1783948656', 'https://cards.scryfall.io/art_crop/front/6/f/6f1c8cb0-38eb-408b-94e8-16db83999b3b.jpg?1783948656', 'Christopher Rush', 'Basic Land — Forest', '', 0, '{}'),
  ('Wastes', 'https://cards.scryfall.io/normal/front/7/0/7019912c-bd9b-4b96-9388-400794909aa1.jpg?1783937889', 'https://cards.scryfall.io/art_crop/front/7/0/7019912c-bd9b-4b96-9388-400794909aa1.jpg?1783937889', 'Jason Felix', 'Basic Land', '', 0, '{}')
on conflict (name) do update set type_line = excluded.type_line, mana_cost = excluded.mana_cost,
  cmc = excluded.cmc, colors = excluded.colors;

create function public.is_basic(name text) returns boolean
language sql immutable set search_path = '' as $$
  select name in ('Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes')
$$;

-- One deck per player per round; it can change until decks lock.
create table public.decks (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null,
  submitted_at timestamptz not null default now(),
  unique (league_id, user_id, round)
);

create table public.deck_cards (
  deck_id uuid not null references public.decks (id) on delete cascade,
  card_name text not null references public.cards (name) on update cascade,
  qty int not null check (qty between 1 and 1000),
  primary key (deck_id, card_name)
);

-- Save (or replace) your deck for the current round, validated here:
-- the round must be in deck building, the deck must reach the minimum size,
-- and no card may appear more often than you pulled it (free basics aside).
create function public.save_deck(p_league uuid, p_cards jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  st text;
  total int;
  min_size int;
  free boolean;
  bad_name text;
  bad_qty int;
  bad_have int;
  did uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform 1 from public.league_players where league_id = p_league and user_id = auth.uid() for update;
  if not found then raise exception 'You’re not in this league.'; end if;
  select * into l from public.leagues where id = p_league;
  select state into st from public.rounds where league_id = p_league and number = l.current_round;
  if l.status <> 'active' or st is distinct from 'building' then
    raise exception 'Decks can only be changed while the round is in deck building.';
  end if;
  if jsonb_typeof(p_cards) <> 'array' then raise exception 'That deck list isn’t valid.'; end if;
  if exists (select 1 from jsonb_to_recordset(p_cards) as x(name text, qty int)
              where x.name is null or x.qty is null or x.qty < 1) then
    raise exception 'That deck list isn’t valid.';
  end if;

  create temp table if not exists _deck (name text primary key, qty int) on commit drop;
  truncate _deck;
  insert into _deck select x.name, sum(x.qty) from jsonb_to_recordset(p_cards) as x(name text, qty int) group by x.name;

  select coalesce(sum(qty), 0) into total from _deck;
  min_size := coalesce((l.settings ->> 'minDeckSize')::int, 40);
  if total < min_size then raise exception 'Your deck has % cards. It needs at least %.', total, min_size; end if;
  if total > 1000 then raise exception 'That deck is too big.'; end if;

  free := coalesce((l.settings ->> 'freeBasics')::boolean, true);
  select d.name, d.qty, coalesce(p.n, 0)::int into bad_name, bad_qty, bad_have
    from _deck d
    left join (select card_name, count(*) n from public.pulls
                where league_id = p_league and user_id = auth.uid() group by card_name) p on p.card_name = d.name
   where not (free and public.is_basic(d.name)) and d.qty > coalesce(p.n, 0)
   order by d.name limit 1;
  if bad_name is not null then
    if bad_have = 0 then raise exception 'You haven’t pulled %.', bad_name; end if;
    raise exception 'Your deck has % copies of %, but you pulled %.', bad_qty, bad_name, bad_have;
  end if;

  insert into public.decks (league_id, user_id, round) values (p_league, auth.uid(), l.current_round)
  on conflict (league_id, user_id, round) do update set submitted_at = now()
  returning id into did;
  delete from public.deck_cards where deck_id = did;
  insert into public.deck_cards (deck_id, card_name, qty) select did, name, qty from _deck;
  return did;
end $$;

-- Creator: close pack opening and start deck building.
create function public.start_building(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then raise exception 'Only the league creator can do that.'; end if;
  update public.rounds set state = 'building' where league_id = p_league and number = l.current_round and state = 'opening';
  if not found then raise exception 'This round isn’t in pack opening.'; end if;
end $$;

-- Creator: lock decks and move to matches. Every player needs a deck.
create function public.lock_decks(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  waiting text;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then raise exception 'Only the league creator can do that.'; end if;
  if not exists (select 1 from public.rounds where league_id = p_league and number = l.current_round and state = 'building') then
    raise exception 'This round isn’t in deck building.';
  end if;
  select string_agg(p.display_name, ', ' order by p.display_name) into waiting
    from public.league_players lp join public.profiles p on p.id = lp.user_id
   where lp.league_id = p_league
     and not exists (select 1 from public.decks d where d.league_id = p_league and d.user_id = lp.user_id and d.round = l.current_round);
  if waiting is not null then raise exception 'Still waiting for decks from: %.', waiting; end if;
  update public.rounds set state = 'playing' where league_id = p_league and number = l.current_round;
end $$;

-- Opening ends by itself once every player has opened every pack.
create function public.finish_opening_when_done() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
begin
  select * into l from public.leagues where id = new.league_id;
  if not exists (
    select 1 from public.league_players lp
     where lp.league_id = new.league_id
       and (select count(*) from public.opened_packs o
             where o.league_id = new.league_id and o.user_id = lp.user_id and o.round = l.current_round)
           < public.packs_for_round(l.settings, l.current_round)) then
    update public.rounds set state = 'building'
     where league_id = new.league_id and number = l.current_round and state = 'opening';
  end if;
  return null;
end $$;

-- After the pulls are saved (end of open_pack), so it runs once per pack.
create constraint trigger opening_done
  after insert on public.opened_packs
  deferrable initially deferred
  for each row execute function public.finish_opening_when_done();

-- Progress now includes whether each player has a deck this round.
drop function public.round_progress(uuid);
create function public.round_progress(p_league uuid)
returns table (user_id uuid, opened bigint, allowed int, has_deck boolean)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         (select count(*) from public.opened_packs o
           where o.league_id = l.id and o.user_id = lp.user_id and o.round = l.current_round),
         public.packs_for_round(l.settings, l.current_round),
         exists (select 1 from public.decks d where d.league_id = l.id and d.user_id = lp.user_id and d.round = l.current_round)
    from public.leagues l join public.league_players lp on lp.league_id = l.id
   where l.id = p_league and public.is_league_member(p_league)
$$;

-- Decks follow the same visibility rule as collections.
alter table public.decks enable row level security;
alter table public.deck_cards enable row level security;
create policy "see decks you're allowed to" on public.decks
  for select to authenticated using (public.can_see_pulls(league_id, user_id, round));
create policy "see deck cards you're allowed to" on public.deck_cards
  for select to authenticated using (exists (
    select 1 from public.decks d where d.id = deck_id and public.can_see_pulls(d.league_id, d.user_id, d.round)));

grant select on public.decks, public.deck_cards to authenticated;
revoke execute on function public.save_deck(uuid, jsonb), public.start_building(uuid), public.lock_decks(uuid),
  public.round_progress(uuid), public.finish_opening_when_done() from public, anon;
grant execute on function public.save_deck(uuid, jsonb), public.start_building(uuid), public.lock_decks(uuid),
  public.round_progress(uuid), public.is_basic(text) to authenticated;
