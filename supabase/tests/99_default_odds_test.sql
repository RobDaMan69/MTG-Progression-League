-- The default odds (migration 0031): 10 cards, always at least one rare or mythic,
-- and about 1 + 9 × 7% ≈ 1.63 rares or mythics a pack, 30% of them mythic.
create temp table drolls as
  select (select array_agg(rars[i]) from unnest(public.roll_indexes(rars, 10 + 0 * n, o)) i) as got
    from generate_series(1, 1500) n,
         lateral (select array_fill('common'::text, array[20]) || array_fill('uncommon'::text, array[10])
                         || array_fill('rare'::text, array[10]) || array_fill('mythic'::text, array[10]) as rars,
                         '{"common":{"g":6,"w":0},"uncommon":{"g":3,"w":0},"rare":{"g":1,"w":7},"mythic":{"g":0,"w":3},"upgrade":{"chance":7,"rare":70,"mythic":30,"rareSlots":true}}'::jsonb as o) x;
select test.ok((select bool_and(array_length(got, 1) = 10) from drolls), 'every default pack has 10 cards');
select test.ok((select bool_and((select count(*) from unnest(got) r where r in ('rare', 'mythic')) >= 1) from drolls),
  'every default pack has a rare or mythic');
select test.ok((select avg((select count(*) from unnest(got) r where r in ('rare', 'mythic'))) between 1.5 and 1.76 from drolls),
  'common and uncommon slots sometimes become rare or mythic');
select test.ok((select avg((select count(*) from unnest(got) r where r = 'mythic')) between 0.4 and 0.58 from drolls),
  'about 30% of rares or mythics are mythic');
