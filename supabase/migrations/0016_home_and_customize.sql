-- Home screen art and player customizations.
--
-- profiles.prefs holds a player's choices from the Customize page (colours,
-- background, featured card art). Only they can change it; lib/prefs.ts
-- checks every value before it's used.
-- random_art() picks the home screen's card art from the card cache
-- (creatures first), so no Scryfall call is needed.

alter table public.profiles
  add column prefs jsonb not null default '{}'
    check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 4000);
grant update (prefs) on public.profiles to authenticated;

create function public.random_art()
returns table (name text, art text, artist text)
language sql volatile security definer set search_path = '' as $$
  (select c.name, c.art, c.artist from public.cards c
    where c.art is not null and c.type_line ilike '%creature%'
    order by random() limit 1)
  union all
  (select c.name, c.art, c.artist from public.cards c
    where c.art is not null
      and not exists (select 1 from public.cards x where x.art is not null and x.type_line ilike '%creature%')
    order by random() limit 1)
$$;

revoke execute on function public.random_art() from public, anon;
grant execute on function public.random_art() to authenticated;
