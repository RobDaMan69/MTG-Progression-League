-- What the signed-in player needs to do next in each of their running leagues,
-- for the leagues panel on every page, in one call. Before this the panel made
-- four requests per league on every page view.
create function public.my_league_steps()
returns table (league_id uuid, round_state text, opened bigint, allowed int, has_deck boolean, deck_locked boolean,
               crafts_left bigint, to_report bigint, to_confirm bigint)
language sql stable security definer set search_path = '' as $$
  select l.id,
         r.state,
         (select count(*) from public.opened_packs o
           where o.league_id = l.id and o.user_id = auth.uid() and o.round = l.current_round),
         public.packs_allowed(l.id, auth.uid(), l.current_round),
         exists (select 1 from public.decks d
                  where d.league_id = l.id and d.user_id = auth.uid() and d.round = l.current_round),
         exists (select 1 from public.decks d
                  where d.league_id = l.id and d.user_id = auth.uid() and d.round = l.current_round and d.locked_at is not null),
         (select count(*) from public.crafts c
           where c.league_id = l.id and c.user_id = auth.uid() and c.round = l.current_round and c.card_name is null),
         (select count(*) from public.matches m
           where m.league_id = l.id and m.round = l.current_round and (m.player_a = auth.uid() or m.player_b = auth.uid())
             and m.player_b is not null and not m.confirmed and m.reported_by is null),
         (select count(*) from public.matches m
           where m.league_id = l.id and m.round = l.current_round and (m.player_a = auth.uid() or m.player_b = auth.uid())
             and m.player_b is not null and not m.confirmed and m.reported_by is not null and m.reported_by <> auth.uid())
    from public.leagues l
    join public.league_players lp on lp.league_id = l.id and lp.user_id = auth.uid()
    left join public.rounds r on r.league_id = l.id and r.number = l.current_round
   where l.status = 'active'
$$;
revoke execute on function public.my_league_steps() from public, anon;
grant execute on function public.my_league_steps() to authenticated;
