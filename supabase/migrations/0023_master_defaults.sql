-- New defaults: Master Packs of 10 cards (1 guaranteed rare), and each round
-- 3 Master Packs then 3 unlocked packs. New leagues get these from the app.
-- Leagues not started yet that never saved a Master Pack size get 10, matching
-- what their settings page shows; their other rules stay as the creator set them.
update public.leagues
   set settings = settings || '{"masterSize":10}'::jsonb
 where status = 'setup' and not settings ? 'masterSize';
