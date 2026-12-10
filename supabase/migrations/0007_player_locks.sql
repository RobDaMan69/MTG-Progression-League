-- Each player locks their own deck. When the last player locks, the round
-- moves to playing. Other players' decks from a round become visible only
-- once that round is complete; collections follow the league's setting,
-- where the default ('after_lock') now means "after each round ends".

alter table public.decks add column locked_at timestamptz;

-- A locked deck can't be changed.
create or replace function public.save_deck(p_league uuid, p_cards jsonb) returns uuid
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
  if l.status <> 'active' or st not in ('opening', 'building') then
    raise exception 'Decks are locked for this round.';
  end if;
  if exists (select 1 from public.decks where league_id = p_league and user_id = auth.uid()
               and round = l.current_round and locked_at is not null) then
    raise exception 'Your deck is locked for this round.';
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

-- Lock your deck for the current round. Final. When everyone has locked,
-- the round moves on to matches.
create function public.lock_my_deck(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  st text;
  did uuid;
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
     where lp.league_id = p_league
       and not exists (select 1 from public.decks d
                        where d.league_id = p_league and d.user_id = lp.user_id
                          and d.round = l.current_round and d.locked_at is not null)) then
    update public.rounds set state = 'playing' where league_id = p_league and number = l.current_round;
  end if;
end $$;

-- The creator no longer locks decks for everyone.
drop function public.lock_decks(uuid);

-- Progress also says whether each deck is locked.
drop function public.round_progress(uuid);
create function public.round_progress(p_league uuid)
returns table (user_id uuid, opened bigint, allowed int, has_deck boolean, deck_locked boolean)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         (select count(*) from public.opened_packs o
           where o.league_id = l.id and o.user_id = lp.user_id and o.round = l.current_round),
         public.packs_for_round(l.settings, l.current_round),
         exists (select 1 from public.decks d where d.league_id = l.id and d.user_id = lp.user_id and d.round = l.current_round),
         exists (select 1 from public.decks d where d.league_id = l.id and d.user_id = lp.user_id
                   and d.round = l.current_round and d.locked_at is not null)
    from public.leagues l join public.league_players lp on lp.league_id = l.id
   where l.id = p_league and public.is_league_member(p_league)
$$;

-- Collections: yours always; others' per the league setting, by round.
create or replace function public.can_see_pulls(p_league uuid, p_user uuid, p_round int) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or (public.is_league_member(p_league) and exists (
    select 1 from public.leagues l
    left join public.rounds r on r.league_id = l.id and r.number = p_round
    where l.id = p_league and (
      l.status = 'complete'
      or coalesce(l.settings ->> 'visibility', 'after_lock') = 'always'
      or (coalesce(l.settings ->> 'visibility', 'after_lock') = 'after_lock' and r.state = 'complete'))))
$$;

-- Decks: yours always; others' only once that round is complete
-- (or the league has ended), and never before the league ends if the league
-- keeps everything hidden until then.
create function public.can_see_deck(p_league uuid, p_user uuid, p_round int) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or (public.is_league_member(p_league) and exists (
    select 1 from public.leagues l
    left join public.rounds r on r.league_id = l.id and r.number = p_round
    where l.id = p_league and (
      l.status = 'complete'
      or (coalesce(l.settings ->> 'visibility', 'after_lock') <> 'after_league' and r.state = 'complete'))))
$$;

drop policy "see decks you're allowed to" on public.decks;
drop policy "see deck cards you're allowed to" on public.deck_cards;
create policy "see decks you're allowed to" on public.decks
  for select to authenticated using (public.can_see_deck(league_id, user_id, round));
create policy "see deck cards you're allowed to" on public.deck_cards
  for select to authenticated using (exists (
    select 1 from public.decks d where d.id = deck_id and public.can_see_deck(d.league_id, d.user_id, d.round)));

revoke execute on function public.lock_my_deck(uuid), public.round_progress(uuid), public.can_see_deck(uuid, uuid, int) from public, anon;
grant execute on function public.lock_my_deck(uuid), public.round_progress(uuid), public.can_see_deck(uuid, uuid, int) to authenticated;
