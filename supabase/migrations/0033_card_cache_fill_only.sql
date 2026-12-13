-- The card cache (public.cards) is shared by every pack, the default packs
-- included. Signed-in players could update any card in it, so anyone could
-- change how the default packs' cards look (their picture, art or name)
-- without touching the packs. The site only ever fills in what's missing
-- (art, artist, type, mana cost, colours), so for signed-in players the cache
-- is now fill-only: a card's name and picture never change, and a detail that
-- is already set stays as it is. The SQL Editor (no signed-in user) can still
-- change anything.
create function public.guard_card_cache() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  new.name      := old.name;
  new.img       := old.img;
  new.art       := coalesce(old.art, new.art);
  new.artist    := coalesce(old.artist, new.artist);
  new.type_line := coalesce(old.type_line, new.type_line);
  new.mana_cost := coalesce(old.mana_cost, new.mana_cost);
  new.cmc       := coalesce(old.cmc, new.cmc);
  new.colors    := coalesce(old.colors, new.colors);
  return new;
end $$;
revoke execute on function public.guard_card_cache() from public, anon, authenticated;

create trigger guard_card_cache before update on public.cards
  for each row execute function public.guard_card_cache();
