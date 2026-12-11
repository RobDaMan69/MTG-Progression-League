-- Home screen art: the featured Master Pack is now the one with the most cards
-- (the site owner's main pack), not the oldest one, and every card in it is
-- returned (the browser shuffles them and goes through all before repeating).
-- To feature a specific Master Pack instead, run in the SQL Editor:
--   update public.site_config set home_pack = (select id from public.pack_types where name = 'Pack name' and is_master);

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
  )
  select distinct on (c.name) c.name, c.art, coalesce(c.artist, '')
    from public.pack_type_cards ptc
    join public.cards c on c.name = ptc.card_name
   where c.art is not null and ptc.pack_type_id = (select id from featured)
   order by c.name
   limit 2000
$$;
revoke execute on function public.home_art_pool() from public;
grant execute on function public.home_art_pool() to anon, authenticated;
