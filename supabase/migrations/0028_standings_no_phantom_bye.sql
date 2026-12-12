-- Standings: a player with no confirmed matches yet showed "1 bye", because
-- the empty row from the left join counted as a match with no opponent.
-- Only real matches count now. Nothing else changes.
create or replace function public.league_standings(p_league uuid)
returns table (user_id uuid, wins int, losses int, draws int, byes int, played int)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         count(*) filter (where m.winner = lp.user_id)::int,
         count(*) filter (where m.player_b is not null and m.winner is not null and m.winner <> lp.user_id)::int,
         count(*) filter (where m.player_b is not null and m.winner is null)::int,
         count(*) filter (where m.id is not null and m.player_b is null)::int,
         count(*) filter (where m.player_b is not null)::int
    from public.league_players lp
    left join public.matches m
      on m.league_id = lp.league_id and m.confirmed
     and lp.user_id in (m.player_a, m.player_b)
     and exists (select 1 from public.rounds r
                  where r.league_id = m.league_id and r.number = m.round and r.kind = 'normal')
   where lp.league_id = p_league
   group by lp.user_id
$$;
