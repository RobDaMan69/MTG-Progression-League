# Progression League

See `CLAUDE.md` for the full brief. `pack-workshop.html` is the original prototype.

## Step 1 (done): pack designer and opener

- `lib/roll.ts`: the pack roller, a plain function. Tests in `tests/roll.test.ts`.
- `lib/backup.ts`: reads the prototype's JSON backup format.
- `lib/scryfall.ts` + `app/api/scryfall/*`: all Scryfall calls go through the server
  (User-Agent and Accept headers, at most 10 requests/second, in-memory cache for now).
- `components/`: the workshop UI, ported from the prototype.

Packs are still saved in the browser. To bring packs over from the prototype, use
"Download backup" there and "Restore backup" here. Logins and the database come in step 2.

## Step 2: logins, leagues and settings

- Sign in with Discord or an emailed link (Supabase Auth). `proxy.ts` keeps sessions fresh.
- `supabase/migrations/0001_leagues.sql`: tables and row-level security. The app only uses
  the public key, so every permission rule is in that file. Run new migrations in the
  Supabase SQL Editor, in order.
- `lib/settings.ts`: every league rule with its default. Always read settings through
  `normalizeSettings()`. `lib/describe.ts` puts them into plain words for players.
- `app/leagues/actions.ts`: server actions for leagues, settings, players and pack types.
- Packs belong to the person who made them (their pack collection, on the home page;
  `/packs/[id]` edits one). A league's creator chooses which of their packs players may open
  (`league_pack_types`). `pack_types.odds` is a JSON column (guaranteed + weight per rarity)
  rather than a separate `pack_type_odds` table.
- Starting a league (`start_league`) copies its chosen packs into `league_packs`, so later
  edits to a pack don't change a league in progress.
- `/workshop` is the step 1 sandbox for signed-out visitors, saved in the browser. The home
  page offers to add those packs to your collection.

## Step 3: starting a league, opening packs, collections

- `supabase/migrations/0004_rounds_and_opening.sql`: rounds, the league's pack copies,
  opened packs and pulls. Players can only read these; every write goes through
  `start_league()` and `open_pack()`.
- The real pack roll happens in the database (`roll_indexes`), because the app only has the
  public key: if the server rolled in TypeScript and then saved, a player could save cards
  directly. It follows the same rules as `lib/roll.ts`, which still powers the test opener,
  and `supabase/tests/opening_test.sql` repeats the roller tests against it.
- `open_pack()` takes a request id made once per click; repeating it returns the same pack,
  so a double-click, retry or refresh never rolls twice.
- Who can see whose pulls follows the league's visibility setting, per round (`can_see_pulls`).
- Collection filters use type, colors and mana cost, fetched from Scryfall's collection
  endpoint the first time a card is shown and cached in `cards`.
- Card details (type, colors, mana cost) are fetched when a card is added to a pack and when a
  league starts (`lib/cardCache.ts`), with a name search for cards Scryfall's bulk lookup misses.

## Step 4: decks

- `supabase/migrations/0005_decks.sql`: `decks` (one per player per round) and `deck_cards`.
  `save_deck()` validates on the server: round in deck building, minimum size, and no more
  copies than pulled (free basics aside). Basic lands are seeded into the card cache.
- Round flow: opening -> building (automatically when everyone has opened every pack) ->
  playing (when every player has locked their own deck with `lock_my_deck()`, migration 0007).
  Players can save decks during opening too.
- Other players' decks from a round are visible once that round is complete (`can_see_deck`);
  collections follow the league's visibility setting, by round (`can_see_pulls`).
- `lib/deck.ts`: the same checks in the browser for instant feedback, grouping, text export.

## Step 5: matches, standings, winning

- `supabase/migrations/0008_matches.sql`: `matches` and `round_bonus` (catch-up packs).
  Players only read them; every write goes through the functions below.
- Pairings (`make_pairings`) run when the last player locks: players are shuffled, then the
  circle method gives each up to `opponentsPerRound` different opponents. With an odd count,
  whoever sits out a pass gets a bye (a win if `byeIsWin`) or, with `extra_match`, an extra
  match against someone they haven't played that round.
- `report_result()`: either player reports from their side (best of three needs the game
  score). The other player confirms with `confirm_result()`, or reports something different,
  which the first player then confirms. The creator can set or fix any result (`set_result()`).
- When every match in the round is confirmed, the round is complete (so its decks become
  visible) and `finish_round_if_done()` either opens the next round, with catch-up packs for
  players at least `behindBy` wins behind the leader, or decides the league.
- Winning: the most wins at or over `winsToWin`. A tie goes to the league's tiebreak
  (head to head, fewest losses, shared, or a playoff). If head to head or fewest losses is still
  tied, or the rule is playoff, the tied players play a playoff round with their latest decks;
  playoff results don't count in the standings.
- Matches tab: your matches with report and confirm, the standings, every round's results, and
  the creator's fix controls.

## Step 6: invites and polish

- `supabase/migrations/0009_public_invites.sql`: invite links show the league (name, who
  invited you, players so far) before signing in; sign-in returns to the invite, where the new
  player sets their name and joins. Joining still needs an account.
- Invite box: copy link, copy a ready-made invite message, or share on phones.
- Home page: each league shows your next step (open packs, lock your deck, report or
  confirm matches) or what you're waiting for (`lib/todo.ts`).
- Page titles, friendly error / not-found pages, a phone-friendly layout, and the Wizards
  Fan Content Policy notice with Scryfall credit in the footer.

## Rewards and the Master Pack

- `supabase/migrations/0010_rewards_and_master_pack.sql`.
- When a round ends, `grant_round_rewards()` gives x-0 players extra packs next round
  (`round_bonus`, with the reason) and 0-x players crafts (`crafts`). `craft_card()` checks the
  craft, that the player opened that pack this round and hasn't locked, and that the card is a
  rare or mythic in it, then adds it to their pulls (marked `crafted`).
- `create_master_pack()` makes the designer's Master Pack; `sync_master_pack()` rebuilds its
  cards whenever a pack is saved or deleted.

## Master Pack rounds

- `supabase/migrations/0011_master_pack_rounds.sql`, league setting `openingMode: 'master'` with
  `masterPacks` per round. `start_league()` checks the league has a Master Pack that guarantees a
  rare or mythic, and fills the league's copy with every card from the league's other packs.
- `open_pack()` requires the Master Packs first, then only packs listed by `unlocked_packs()`:
  each non-crafted rare or mythic pulled from a Master Pack this round unlocks every league pack
  containing that card.

## Profiles, invites, deleting leagues

- `supabase/migrations/0012_avatars_invites_delete.sql`: `profiles.avatar_art` (Scryfall art
  only); `/welcome` asks for a name and picture after first sign-in (`lib/profile.ts`).
- `league_invites`: the creator finds players with `search_players()` and invites them
  (`invite_player`, `cancel_invite`); invitees see `my_invites()` on the home page and
  `answer_invite()`. Joining by link clears an invite.
- `delete_league()`: the creator deletes a league at any stage; everything cascades.
- `supabase/migrations/0013_master_rounds_default.sql`: Master Pack rounds are now the default
  (4 Master Packs, then 4 unlocked packs a round). Existing leagues keep the rules they had.
- Opening UI (`components/opening/`): `PackContents` (pop-up card list for any pack except the
  Master Pack), `RipStage` (pack floats to the centre, click to rip, cards unfold, click outside
  to clear; opens one pack or a queue), `CraftStage` (holographic scan-in, flash, light streaks and a
  WebAudio chime; sounds and effects in `lib/fx.ts`). `OpenPacks` runs Master Packs first, then a summary of the pulls and the
  packs they unlocked, then the other packs.

## Tests

```bash
npm test
```

```bash
./scripts/test-db.sh
```

The second runs the migrations and the permission tests (`supabase/tests`) against a
throwaway local Postgres, with a small stand-in for Supabase's auth schema.

## Run it

```bash
npm install
npm test
npm run dev
```

Then open http://localhost:3000.
- `supabase/migrations/0014_test_bots.sql`: test bots (`profiles.is_bot`, `add_test_player()`).
  A bot has an `auth.users` row with no email or password, so it can't sign in. Opening and
  locking skip bots; triggers on `matches` confirm results against bots and decide bot-vs-bot
  matches.
- Layout: `components/Logo.tsx` (SVG lettering, fonts Metamorphous and Grenze Gotisch via
  `next/font`), `components/SideNav.tsx` (tabs), pages `/leagues`, `/packs`, `/profile`.
- `supabase/migrations/0015_crafts_and_next_round.sql`: crafts are rare only, not from the Master
  Pack, and only once all the round's packs are opened. `finish_round_if_done()` no longer starts
  the next round; the creator calls `start_next_round()`, which hands out rewards and catch-up packs.
  `components/RoundAnnouncer.tsx` shows the new-round banner and the rewards pop-up.
- `supabase/migrations/0016_home_and_customize.sql`: `profiles.prefs` (Customize choices) and
  `random_art()` for the home screen. Pages `/history` (`lib/history.ts`) and `/customize`
  (`components/CustomizeForm.tsx`, `lib/prefs.ts`); `/profile` now redirects to `/customize`.
- `supabase/migrations/0017_home_art_pool.sql`: `home_art_pool()` gives the home screen's art: cards from
  the featured Master Pack (the earliest-created one unless `site_config.home_pack` is set). The menu column
  (`components/MainMenu.tsx`) is on every page; the home art crossfades every 15 seconds.
- `supabase/migrations/0018_home_art_biggest_master.sql`: the featured Master Pack is the one with the
  most cards, and `home_art_pool()` returns all of it; `HomeArt` deals it like a shuffled deck.
- `supabase/migrations/0019_card_art_backfill.sql`: cached cards get their art crop from the card image
  address; `fillCardArt` (`lib/cardCache.ts`) looks up the artist of that exact printing once.
- `supabase/migrations/0020_default_packs.sql`: **default packs**. Every pack of one account (the owner of the
  featured home pack, i.e. the site owner) shows for every player under "Default packs", live and read-only, and
  league creators can choose them for their leagues. A league copies its packs when it starts, so edits never
  change a running league. Change the account with
  `update public.site_config set default_packs_owner = (select owner_id from public.pack_types where id = '<pack id>');`
  or turn it off with `update public.site_config set default_packs_owner = null;`.
- `supabase/migrations/0021_protect_default_packs.sql`: only the default packs' owner can change them, by any
  route: a guard trigger on `pack_types` and `pack_type_cards` (holds even inside security-definer functions),
  `sync_master_pack` limited to the caller's own packs, and `site_config` closed to everyone but the SQL Editor.

- `supabase/imports/`: one-off data imports, run by hand in the SQL Editor (not migrations).
  `2026-12-pack-lists.sql` adds the 54 packs from Pack_Lists.zip to the site owner's collection; safe to re-run.
- `supabase/migrations/0022_league_master_packs.sql`: **Master Packs only exist in leagues.** Designers' Master
  Packs are deleted (running leagues keep their own copy) and saving a pack no longer rebuilds one.
  `start_league()` in Master Pack mode makes the league's Master Pack: one copy of every card from the packs the
  league launched with, `masterSize` cards with `masterRares` guaranteed rares (league settings, default 10 and 1),
  cover art from its first mythic. `home_art()` returns the home screen's art pool as one jsonb list (the default
  packs' cards, or `site_config.home_pack`'s), so the API's 1000-row limit no longer cuts it to 1000 cards.
- `supabase/migrations/0023_master_defaults.sql`: new defaults are 10-card Master Packs with 1 guaranteed rare, and
  3 Master Packs then 3 unlocked packs a round. Leagues still in setup without a saved Master Pack size get 10.
- `supabase/migrations/0024_pack_cases.sql`: **cases**, folders of packs (`pack_cases`, `pack_case_packs`). Your own
  packs and the default packs can go in your cases; the default packs' owner's cases are visible to everyone,
  read-only. Pages: the Cases section of `/packs`, `/packs/cases/[id]`. The league pack picker has Select all /
  Clear all and a button per case that ticks all its packs (`setLeaguePacks`).
- `supabase/migrations/0025_card_cache_batch.sql`: `save_card_cache(jsonb)` saves looked-up card data for many
  cards in one call (`lib/cardCache.ts`, 500 per call). Starting a league no longer waits for Scryfall: the card
  types for its packs are looked up in the background (`after()`).
- `supabase/migrations/0026_master_pack_upgrades.sql`: league Master Packs are 10 cards (6 common, 3 uncommon,
  1 guaranteed rare) and each common or uncommon slot has a 10% chance to be a rare (70%) or mythic (30%) instead.
  The roller (`roll_indexes`, and `lib/roll.ts`) supports optional `odds.upgrade = {chance, rare, mythic}`;
  packs without it roll as before. Leagues already running keep their Master Pack's odds.
- `supabase/migrations/0027_my_league_steps.sql`: `my_league_steps()` gives the leagues panel every running
  league's next step in one call (it made four requests per league, on every page). `lib/todo.ts` falls back to
  the old queries until the migration has run.

## Keeping it fast

- Sign-in is checked on the server with `getClaims()` (the project signs sessions with an asymmetric key),
  so no page waits on Supabase's auth server. `currentUser`, `myId`, `getLeague` and `getMatchHistory` are
  wrapped in React `cache()`: loaded once per request even when the layout and the page both ask.
- Independent queries run together (`Promise.all`); the menu's record, leagues panel and invite badge
  stream in behind `Suspense` so they never hold up the page.
- Every route has a `loading.tsx` whose skeleton uses the page's own classes (panels, grids, card and booster
  shapes, tables), so the page appears instantly and nothing moves when the data arrives. The pieces live in
  `components/Skeleton.tsx`; the pack editor's is `components/PackEditorSkeleton.tsx`, measured against the
  real editor at desktop and phone widths.
- No layout shift after loading: anything the browser remembers that changes the layout is also put in a cookie
  so the server can render it right the first time (`msd_…` for a closed Master Pack summary, `wsp` for how many
  workshop packs this browser holds). Card images reserve their space with `aspect-ratio`.
- Pages never wait for one query before starting the next when they don't have to. League pages ask for the
  league and everything else at once (rows for "this round" are fetched for every round, a handful, and filtered
  here; anything that truly needs the league's round is chained onto it with `.then`). Pages start their data
  alongside the profile check, and the root layout starts the menu's leagues panel, record and invite badge
  (`getMyLeagues`, `getMatchHistory`, `getMyInvites`, all `cache()`d) before it awaits the profile.
- One request instead of several: match and deck history embed league names and players; the leagues panel uses
  `my_league_steps()`; league card lists are filtered by league in the same request as the packs.
- Scryfall is never waited on while a page loads or a pack saves: missing card details are looked up in `after()`.
- Pack cover art is an `<img loading="lazy">` inside the wrapper (not a CSS background, which browsers fetch for
  every pack on the page at once). The sign-in page loads the Supabase browser client after it's up.
- Lists that can pass 1000 rows (a player's pulls, card lists) are read a page of 1000 at a time.
- Pack lists (Packs page, league pack picker, league overview and settings) load each pack's card count, not its
  cards (`getMyPacks`, `getDefaultPacks`, `getLeaguePacks` in `lib/leagueData.ts`). Card lists load only where
  they're shown, a page of 1000 rows at a time; "Download all as a backup" fetches them when clicked.
- Links are `next/link` (prefetched when they scroll into view); pages that navigate after a save prefetch where
  they're going (`router.prefetch`). Long image grids load lazily.
- Scryfall lookups that only matter later (artist credits) run with `after()`, once the response has gone.
- Light on the machine, even on big, fast monitors: the background's slow drift is stepped 10 times a second
  by `components/Ambient.tsx` (not CSS animations, which redraw at the display's full refresh rate); every
  other effect moves with transforms only (no per-frame repaints, blurs or blend modes); panels don't blur
  what's behind them; the home art's effects only run on the home screen; and everything ambient pauses
  while the window isn't focused (e.g. a game in front) or after 3 minutes untouched.
- Vercel's functions run in `iad1` (`regions` in `vercel.json`), next to the Supabase project in us-east-1.
