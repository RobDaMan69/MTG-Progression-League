-- Pack colours and standard booster odds.
--   1. Packs get colours: the mana symbols they represent ('' to 'WUBRG', in that
--      order). A league's copy of a pack takes its colours from the pack it was
--      copied from, so start_league needs no change.
--   2. save_pack_type saves the colours (the odds, including the optional
--      upgrade odds, are saved whole as before).
--   3. The default packs become standard 10-card boosters: 6 commons,
--      3 uncommons and 1 rare-or-mythic slot (70% rare, 30% mythic). Running
--      leagues keep their own copies and don't change.

-- 1.
alter table public.pack_types
  add column if not exists colors text not null default '' check (colors ~ '^W?U?B?R?G?$');
alter table public.league_packs
  add column if not exists colors text not null default '' check (colors ~ '^W?U?B?R?G?$');

create or replace function public.league_pack_colors() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source_id is not null and new.colors = '' then
    select colors into new.colors from public.pack_types where id = new.source_id;
    new.colors := coalesce(new.colors, '');
  end if;
  return new;
end $$;
revoke execute on function public.league_pack_colors() from public, anon, authenticated;
drop trigger if exists league_pack_colors on public.league_packs;
create trigger league_pack_colors before insert on public.league_packs
  for each row execute function public.league_pack_colors();

-- 2.
create or replace function public.save_pack_type(p_id uuid, p_pack jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
  -- Only W, U, B, R, G, each once, always in that order.
  cols text := (select string_agg(c, '' order by strpos('WUBRG', c))
                  from unnest(array['W', 'U', 'B', 'R', 'G']) c
                 where strpos(upper(coalesce(p_pack ->> 'colors', '')), c) > 0);
begin
  cols := coalesce(cols, '');
  if pid is null then
    insert into public.pack_types (name, size, odds, cover_art, cover_artist, colors, position)
    values (p_pack ->> 'name', (p_pack ->> 'size')::int, p_pack -> 'odds',
            p_pack -> 'cover' ->> 'art', p_pack -> 'cover' ->> 'artist', cols,
            coalesce((select max(position) + 1 from public.pack_types where owner_id = auth.uid()), 0))
    returning id into pid;
  else
    update public.pack_types
       set name = p_pack ->> 'name', size = (p_pack ->> 'size')::int, odds = p_pack -> 'odds',
           cover_art = p_pack -> 'cover' ->> 'art', cover_artist = p_pack -> 'cover' ->> 'artist',
           colors = cols
     where id = pid and owner_id = auth.uid();
    if not found then raise exception 'You can''t edit this pack.'; end if;
  end if;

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
  return pid;
end $$;

-- 3. (Run from the SQL Editor, which the default-pack guard allows.)
update public.pack_types
   set size = 10,
       odds = jsonb_build_object(
         'common',   jsonb_build_object('g', 6, 'w', 70),
         'uncommon', jsonb_build_object('g', 3, 'w', 20),
         'rare',     jsonb_build_object('g', 1, 'w', 8),
         'mythic',   jsonb_build_object('g', 0, 'w', 2),
         'upgrade',  jsonb_build_object('chance', 0, 'rare', 70, 'mythic', 30, 'rareSlots', true))
 where owner_id = (select default_packs_owner from public.site_config);
