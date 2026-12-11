-- Cards added to packs were cached with only their card image, so most had no
-- art crop and the home screen skipped them. Scryfall's art crop lives at the
-- same address with "art_crop" in place of "normal", so fill it in from that.
-- The artist is looked up by the app (from Scryfall) and saved the first time
-- it's needed.

update public.cards
   set art = regexp_replace(img, '^https://cards\.scryfall\.io/(normal|large|small|border_crop)/', 'https://cards.scryfall.io/art_crop/')
 where art is null
   and img ~ '^https://cards\.scryfall\.io/(normal|large|small|border_crop)/front/.*\.jpg';

-- Same rule for any card cached later without art; artist may still be blank.
create or replace function public.home_art_pool()
returns table (name text, art text, artist text)
language sql stable security definer set search_path = '' as $$
  with featured as (
    select coalesce(
      (select home_pack from public.site_config),
      (select pt.id from public.pack_types pt
         join public.pack_type_cards ptc on ptc.pack_type_id = pt.id
        where pt.is_master
        group by pt.id, pt.created_at
        order by count(*) desc, pt.created_at
        limit 1)) as id
  ), arts as (
    select c.name,
           coalesce(c.art, case when c.img ~ '^https://cards\.scryfall\.io/normal/front/.*\.jpg'
                                then replace(c.img, 'https://cards.scryfall.io/normal/', 'https://cards.scryfall.io/art_crop/') end) as art,
           coalesce(c.artist, '') as artist
      from public.pack_type_cards ptc
      join public.cards c on c.name = ptc.card_name
     where ptc.pack_type_id = (select id from featured)
  )
  select distinct on (a.name) a.name, a.art, a.artist from arts a
   where a.art is not null
   order by a.name
   limit 2000
$$;
revoke execute on function public.home_art_pool() from public;
grant execute on function public.home_art_pool() to anon, authenticated;
