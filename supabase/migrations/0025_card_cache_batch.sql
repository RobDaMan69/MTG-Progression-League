-- Save looked-up card data (types, mana, colours, art, artist) for many cards in
-- one call, instead of one request per card. Starting a league with ~1700 cards
-- that had never been looked up made ~1700 separate requests before this.
-- Runs as the caller, so the card cache's own policies still apply.
create function public.save_card_cache(p_cards jsonb) returns void
language sql security invoker set search_path = '' as $$
  update public.cards c
     set type_line = coalesce(x.type_line, c.type_line),
         mana_cost = coalesce(x.mana_cost, c.mana_cost),
         cmc       = coalesce(x.cmc, c.cmc),
         colors    = coalesce(x.colors, c.colors),
         art       = coalesce(x.art, c.art),
         artist    = coalesce(x.artist, c.artist)
    from jsonb_to_recordset(p_cards) as x(name text, type_line text, mana_cost text, cmc numeric, colors text[], art text, artist text)
   where c.name = x.name
$$;
revoke execute on function public.save_card_cache(jsonb) from public, anon;
grant execute on function public.save_card_cache(jsonb) to authenticated;
