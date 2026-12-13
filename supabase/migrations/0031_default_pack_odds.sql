-- Every designed pack gets the new default odds (the pack editor's
-- "Standard booster", also what new packs start with, lib/packs.ts):
--   10 cards = 6 commons, 3 uncommons and 1 rare-or-mythic slot;
--   the rare slot is 70% rare, 30% mythic ("Guaranteed rares can be mythic");
--   every common or uncommon slot has a 7% chance to be a rare or mythic
--   instead, again 70 : 30 ("Every slot has a chance to be rare or mythic");
--   weights: common 0, uncommon 0, rare 7, mythic 3.
-- Pack colours are kept. Leagues that have already started keep their own
-- copies (league_packs), so a running league's odds don't change mid-way.
-- Master Packs (made by leagues, not designers) are left alone.
update public.pack_types
   set size = 10,
       odds = jsonb_build_object(
         'common',   jsonb_build_object('g', 6, 'w', 0),
         'uncommon', jsonb_build_object('g', 3, 'w', 0),
         'rare',     jsonb_build_object('g', 1, 'w', 7),
         'mythic',   jsonb_build_object('g', 0, 'w', 3),
         'upgrade',  jsonb_build_object('chance', 7, 'rare', 70, 'mythic', 30, 'rareSlots', true))
 where not is_master;
