-- Master Pack rounds become the default for new leagues (4 Master Packs, then
-- 4 unlocked packs each round). Leagues that already exist keep the rules they
-- were made with: before this change, a league with no openingMode used free
-- picking, and a master league with no masterPacks opened 2.

update public.leagues
   set settings = settings || '{"openingMode":"free"}'::jsonb
 where not settings ? 'openingMode';

update public.leagues
   set settings = settings || '{"masterPacks":2}'::jsonb
 where settings ->> 'openingMode' = 'master' and not settings ? 'masterPacks';
