-- Players can build and save decks while packs are still being opened,
-- using whatever they've pulled so far. The creator can lock decks during
-- opening or building; unopened packs are lost once decks lock.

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

create or replace function public.lock_decks(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  waiting text;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then raise exception 'Only the league creator can do that.'; end if;
  if not exists (select 1 from public.rounds where league_id = p_league and number = l.current_round
                  and state in ('opening', 'building')) then
    raise exception 'Decks are already locked for this round.';
  end if;
  select string_agg(p.display_name, ', ' order by p.display_name) into waiting
    from public.league_players lp join public.profiles p on p.id = lp.user_id
   where lp.league_id = p_league
     and not exists (select 1 from public.decks d where d.league_id = p_league and d.user_id = lp.user_id and d.round = l.current_round);
  if waiting is not null then raise exception 'Still waiting for decks from: %.', waiting; end if;
  update public.rounds set state = 'playing' where league_id = p_league and number = l.current_round;
end $$;
