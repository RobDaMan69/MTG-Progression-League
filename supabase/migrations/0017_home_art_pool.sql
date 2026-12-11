-- The home screen art, for everyone, comes from one Master Pack: the site's
-- featured pack. By default that's the earliest Master Pack made on the site
-- (the site owner's). To feature a different one, run in the SQL Editor:
--   update public.site_config set home_pack = (select id from public.pack_types where name = 'Pack name' and is_master);

create table public.site_config (
  id boolean primary key default true check (id),
  home_pack uuid references public.pack_types (id) on delete set null
);
insert into public.site_config default values;
alter table public.site_config enable row level security;
-- No policies: only the functions below (and the SQL Editor) read it.

create function public.home_art_pool()
returns table (name text, art text, artist text)
language sql stable security definer set search_path = '' as $$
  select c.name, c.art, coalesce(c.artist, '')
    from public.pack_type_cards ptc
    join public.cards c on c.name = ptc.card_name
   where c.art is not null
     and ptc.pack_type_id = coalesce(
       (select home_pack from public.site_config),
       (select id from public.pack_types where is_master order by created_at limit 1))
   order by random()
   limit 150
$$;

revoke execute on function public.home_art_pool() from public;
grant execute on function public.home_art_pool() to anon, authenticated;
