# Magic: The Gathering Progression League

A website where a group of friends run a progression league. Players open packs designed by the league creator, build 40-card decks, play real games elsewhere (in person, Cockatrice or SpellTable), and report results on the site. The site runs the league, not the games.

`pack-workshop.html` in this folder is a finished prototype of the pack designer and pack opener. Reuse its logic and look; do not start from scratch on those parts.

## How a league works

1. The creator makes a league, configures it (see Settings) and invites players: by link or code, or by searching registered players by name (they accept or decline on their home page). The creator can delete a league at any time; it's removed for every player.
2. Each round, every player chooses packs from the pack types the creator designed (land, artifact, aggro, ramp, control, etc.) and opens them.
3. Cards go into the player's collection. They build a deck from it (minimum 40 cards).
4. Each player locks their own deck. Once everyone has, the site assigns random opponents. Players play and report results; the opponent confirms.
5. When every result is in, the round is complete. The creator presses "Start round N" (at the right end of the league's tab bar: greyed out as "Round N in progress" until every result is in, then glowing) to begin the next one. Every player then sees a "Round N" banner (a light line slices across the screen and opens into a band, with a synth swell) the first time they're in the league for that round (pages check for a new round every 20 seconds), followed by a big "You earned rewards" reveal (a tile per reward: +N extra packs, N crafts, each with why and when; sound and a burst) for any extra packs or crafts they earned.
6. The first player to reach the win target wins the league. Each player sees a one-time champion finale (a sweep of light, rays, the winner's crest and name, record and their best pulls fanned out, with a fanfare); the overview's finished hero has "Replay the finale".

## League settings (all chosen by the creator, all editable until the league starts)

Keep the manager's view calm: few choices up front, sensible defaults, short words. The setup Rules screen shows only the quick choices as big tiles (Length: Short 5 / Standard 10 / Long 15 wins; Packs: Master Packs / Free pick; max players; match format) and folds everything else into "Custom rules". It autosaves (Saving… / Saved), no save button. Before the start the league tabs are Lobby / Packs / Rules; the lobby is a hero with three step tiles (Players, Packs, Rules) and the Start button, plus one invite strip (code, Copy link, Share; the host also gets By name, Add bot, New code) above the roster. After the start the tabs are Overview / Open / Collection / Deck / Matches / Rules (no Open once the league is finished); Rules is read-only for everyone, with the league's packs shelved below. The overview is one leaderboard with each player's round status (packs opened, Building, Locked).


Nothing about the rules should be hard-coded. Store every value below on the league record.

- Number of players (min and max) and an invite link or code
- Packs opened in round 1, and packs opened in each later round (allow a different number per round)
- Which pack types are available, and whether each player can pick any of them or is limited per round
- Opening mode: players pick any packs, or **Master Pack rounds** (the default: 3 Master Packs, then 3 unlocked packs each round): each round every player first opens X Master Packs (each guarantees at least one rare or mythic). Every rare or mythic pulled unlocks all of the league's packs containing that card, and the rest of that round's packs are any mix of unlocked packs. Master Packs exist only inside leagues: when a league starts in this mode it makes its own Master Pack, one copy of every card from the packs it launched with (a card in several packs takes its rarity from the first). Its odds are the same as every designed pack's (the standard booster below): 10 cards = 6 commons, 3 uncommons and 1 guaranteed rare or mythic, every common or uncommon slot has a 7% chance to be a rare or mythic instead, every rare-or-mythic slot is 70% rare, 30% mythic. Its cover is Black Lotus. **Power cards** (`power_cards`: Black Lotus, the five Moxen, Time Walk, Ancestral Recall, Sol Ring, Mana Crypt, Gleemox): with `masterPower` on (default), 1 Master Pack in `masterPowerOdds` (default 300) swaps a common (else an uncommon) for one of them at random, pulled as a mythic; the league copies the list when it starts (migration 0032). Cards per pack, guaranteed rares, upgrade chance and mythic share are league settings (`masterSize`, `masterRares`, `masterUpgrade`, `masterMythic`, `masterPower`, `masterPowerOdds`).
- Cards per pack (per pack type)
- Wins needed to win the league (default 10)
- Opponents per round (default 3), and what to do with odd player counts (extra match or a bye)
- Minimum deck size (default 40), and whether basic lands are free and unlimited
- Match format: single game or best of three
- Tiebreak rule when two players reach the win target in the same round
- Optional catch-up packs for players who are behind
- Round rewards, given the next round: winning every match in a round (x-0) earns extra packs (default 1); losing every match (0-x) earns crafts (default 1). A craft is any rare (not mythic) from the card list of a pack the player opened that round (never the Master Pack), available once they've opened all their packs for the round, and must be used before they lock their deck. Rewards are handed out when the next round starts. Byes don't count; playoffs give no rewards. 0 turns either off. Rewards must always be obvious (`components/RewardStrip.tsx`): a glowing "Round reward" strip on the overview and the Open page before opening ("+1 extra pack: you open 4 instead of 3", "1 craft coming"), the bonus pips dashed in the pack counter, a strip on the Deck page while a craft is unused, a one-time "Your craft is ready" pop-up (`components/CraftReady.tsx`) once every pack is opened, and dimmed "opened" / "Crafted: X" strips after.
- Whether players can see each other's collections (default: a round's cards once that round ends). Other players' decks from a round are only ever visible once that round ends (all its matches played), or at league end if the league hides everything until then.

## Pack design (already prototyped)

- Each pack type has a name, cards per pack, a card list, optional cover art, and its **colours** (`colors`, mana letters in WUBRG order). The editor has the five official mana symbols (`public/mana`, from Scryfall) to click; wherever packs are listed, the five symbols sit under "x per pack · y cards", the pack's colours lit and the rest greyed (`components/ManaRow.tsx`). A league's copy of a pack takes its colours (trigger on `league_packs`).
- **Standard booster** (every pack's default: new packs start as "New pack" with these odds and no colours lit, migration 0031 set every existing designed pack to them, and the editor's "Standard booster" button restores them): 10 cards = 6 guaranteed commons, 3 guaranteed uncommons and 1 rare-or-mythic slot, 70% rare / 30% mythic, and every common or uncommon slot has a 7% chance to be a rare or mythic instead (weights: common 0, uncommon 0, rare 7, mythic 3; `standardOdds()` in `lib/packs.ts`). A blank name saves as "New pack". The editor's odds also have two ticks: "Guaranteed rares can be mythic" (`upgrade.rareSlots`) and "Every slot has a chance to be rare or mythic" (`upgrade.chance` % per common or uncommon slot), with the rare : mythic shares to play with, and an "Average pack" line rolled from the current odds.
- **Default packs:** every pack of the site owner's account (`site_config.default_packs_owner`) appears for every player, live (never copied) and read-only, on their Packs page and in the league pack picker. Only the owner edits them, by any route: row-level security, `save_pack_type` and a guard trigger on both pack tables (migration 0021) reject anyone else, and the shared card cache is fill-only for signed-in players (0033: a card's name and picture never change, details only fill in), so nobody can change how a default pack's cards look either. **Default pack editors** (`default_pack_editors`, migration 0034; tremblayk19 is one): they edit the default packs and cases exactly like the owner (`acts_as`, `is_default_editor`), and a pack or case they create is filed under the owner's account, so it's a default one for everyone at once (`pack_owner()`; the app's "your packs" for an editor are the default packs plus any private packs they made before). Everyone else still makes their own private packs. Add another editor in the SQL Editor (the migration's header shows how). A league copies its packs when it starts, so edits never change a running league.
- **Cases:** folders for packs on the Packs page. A player can put their own packs and the default packs in their cases (a pack can be in several). The default packs' owner's cases show for everyone, read-only. In the league pack picker, picking a case ticks all its packs (again unticks them); "Select all" and "Clear all" work on every pack or one section.
- On the Packs page each of your own packs has a delete button (shown on hover or focus, always on touch screens, with a confirm). Deleting a pack also takes it out of every case and out of leagues that haven't started (running leagues have their own copies).
- The pack editor's "Import a list" takes pasted text or a .txt file: plain names or a Moxfield export ("1 Lightning Bolt (LEA) 161 *F* #Common"). A tag naming a rarity (#Common, #Uncommon, #Rare, #Mythic, also Moxfield's global "#!" tags) or a rarity header ("Rares (12)") sets each card's rarity; untagged cards take the editor's "add as" rarity; a tagged card already in the pack has its rarity updated. "Copy for Moxfield" exports the same format (`lib/cardSort.ts`).
- Designers don't make Master Packs; the Packs page shows only real packs. Lists of packs load without their card lists (a count instead); card lists load only where they're shown, a page of 1000 rows at a time (the API's row limit), so nothing is silently cut off.
- Every card has a rarity: common, uncommon, rare or mythic. The creator sets it per card.
- **Rarity check** (`lib/rarityCheck.ts`): a card should have the same rarity in every pack. The pack editor compares the pack's cards, live, with your other packs and the default packs: a chip in its top bar ("✓ Rarities match other packs" / "⚠ N rarities differ"), a ⚠ on each card that differs, and a panel listing them ("Common in Burn, Rare in this pack") with "Match the other packs" (this pack takes the rarity most other packs use) and a button per rarity that makes the card that rarity here and in all your packs (`setRarityEverywhere`; default packs you don't own keep theirs). The Packs page's "Check rarities" opens `/packs/rarities`, the same list for every pack at once.
- Each rarity has a **guaranteed count** and a **weight**. Guaranteed cards are drawn first. Remaining slots pick a rarity in proportion to the weights, then a random card of that rarity. No duplicates within a pack. If a rarity runs out, skip it and renormalize. Optional **upgrade** odds (`odds.upgrade = {chance, rare, mythic}`, used by league Master Packs): each common or uncommon slot first has `chance` % to become a rare or mythic slot, by the rare : mythic weights; with `rareSlots`, each guaranteed rare is a rare or mythic by those weights too.
- Cover art is the Scryfall `art_crop` of a chosen card, with the artist credited, styled like a glossy plastic wrapper.
- Before opening, players can click any pack except the Master Pack to see its card list in a scrollable pop-up (✕ top right).
- Opening: the pack floats to the centre of the screen, the player taps it, it powers up, a slash of light cuts across it, the halves fall apart, and the cards fly out and flip, each labeled with its rarity; rares and mythics light up with a shimmer. Clicking outside the cards makes them dissipate. Players can open one pack or choose several (up to what they have left); a batch still opens one pack at a time, the next floating in after the cards clear, ending with a summary of every card. "Skip to summary" opens the rest at once.
- In Master Pack rounds the Master Pack is the only pack shown until those are opened; then a summary shows the pulls and, on the right, the packs they unlocked; "Finished" shows all the packs.
- Crafting is a holographic "fabrication": the card starts as a tinted wireframe ghost in targeting brackets, a glowing scan line materialises it, then a flash, a shockwave ring, streaks of light, a synth chime and a "CRAFTED" title.
- **No browser pop-ups.** Every confirm uses the site's own box: `await ask({ title, body, ok, danger, typeToConfirm })` from `lib/ask.ts`, shown by `components/AskHost.tsx` (in the root layout; Escape cancels, focus is trapped and returned). Deleting a started league asks the player to type its name. Never `window.confirm`, `alert` or `prompt`; the one exception is the browser's own "Leave site?" warning for unsaved pack edits (`beforeunload`), which browsers don't allow sites to restyle.
- Respect `prefers-reduced-motion` in all animations. Ambient motion must stay cheap (the pack gloss in lists plays only on hover or focus, the Master Pack's always): transforms and opacity only, no per-frame repaints or large blurs, and it pauses while the window isn't focused or has been untouched for 3 minutes (`components/Ambient.tsx`).
- **Lite mode** (`components/LiteToggle.tsx`): a "Lite" button in the top icon row, per device (cookie `lite`, so the layout renders `data-lite` from the first paint). It turns off what keeps the browser redrawing: the background drift and nebula layers, the art behind non-home pages, the home art's aura, sparks, streaks, shine, float and tilt, pack gloss, skeleton shimmer and looping glows. The pack opening stays. The first time scrolling or pointer movement runs below about 30 frames a second, a small "Running slow?" offer appears once (localStorage `liteOffered`).
- Keep the default cheap too: the background drift steps 4 times a second (each step redraws the whole screen); the home art tilts toward the pointer and crossfades only on the home screen; no `backdrop-filter`.
- Loading states are skeletons shaped like the content they stand in for, never spinners or empty states. Nothing may move once a page has loaded.

## Look and navigation

- Tab icon (`app/icon.svg`, and `app/apple-icon.png` for phone home screens): the logo's gold-to-orange "P" (black and red edge, a slash of light across it, a spark) on a dark violet disc ringed by the five colours of Magic in colour-pie order: white at the top, then blue, black, red, green clockwise.
- Logo "PROGRESSION / The League" in the top left of every page, always a link home: capitals with a big first letter, gold-to-orange fill, thick red outline and black edge, like the classic Magic logo.
- Every page has the home screen's menu column on the left (logo, player card with record, big Leagues / Packs / History / Customize menu with the current section highlighted, room for more, and the active-leagues panel) and the icon row (invites, customize, sign out) at the top right, plus the same game-style look: blocky uppercase headings with highlight bars, angled panels and buttons, tab bars. Other screens follow it: a kicker + big title header (`components/ScreenHead.tsx`), glass panels with a gradient cut-corner frame, packs on shelves like boosters, settings as an options menu (steppers, segmented buttons, switches, a sticky save bar), the league overview as a hero banner with the round track and the leaderboard, the deck builder with a basic-lands strip and a deck panel (big count / minimum, meter, Save, Lock), the collection with a toolbar (search, rarity, type, sort, colour pips), matches as "you vs them" cards with Won / Lost / Draw buttons (past rounds folded), and a switch of player chips on the deck and collection pages to view others when allowed. The design layer lives in `app/screens.css`; keep words short. On phones the column shrinks to the logo and a row of menu links. Phones and tablets: no page may scroll sideways at 360px or wider; the league tab bar stays on one row and scrolls sideways when it doesn't fit (the current tab scrolled into view, the edge with more tabs faded); touch screens get finger-sized targets (about 40px: menu links, colour pips, small links); text boxes use 16px text so phones don't zoom in; pop-ups and sticky panels use `dvh` so a phone's toolbar never hides their bottom.
- Home is a full-screen game-style main menu (blocky Chakra Petch lettering, neon highlight bars): the shared menu column on the left and a card's art filling the right side. The art pool is every card of the default packs (unless `site_config.home_pack` names one pack), returned as one list so the 1000-row limit doesn't apply, the same for everyone; the browser deals them like a shuffled deck (every card once before any repeats, carrying on between visits) and crossfades to the next every 15 seconds, unless the player fixed one on Customize. It's shown no wider than its real size (Scryfall's art_crop, about 626px, is the largest art-only image), so it's never stretched, with the edges faded to the subject, a glow, light streaks, sparks and a slight tilt. The home screen never scrolls. The art and the menu's diagonal gradient (tinted from the player's button and highlight colours) live in the root layout, so they stay put, same card, as you move between pages: full on home, dimmed behind other pages' content, with the artist credit in the bottom corner.
- History: overall record as four tiles (games against test bots are listed but not counted), rivals (win/loss bar against everyone you've played) beside every confirmed match, and every deck you've saved, folded.
- Customize: button colour, highlight colour, background (and whether it drifts), fixed home art, name and picture (Lite mode is the top bar's button, not a saved pref). Stored in `profiles.prefs`, checked by `lib/prefs.ts`.
- Colours from Magic: deep space background, red buttons, gold headings and links. A calm, slowly drifting nebula and star background (still for `prefers-reduced-motion`).

## Discord bot

- The site is the bot; nothing else runs. Players who signed in with Discord (their id from `auth.identities`) get direct messages, as long as they share a Discord server with the bot: round N started (packs to open, extra packs, crafts), their pairings once every deck is locked (with report buttons), a reminder 24 hours into a round if their deck isn't locked, and a request to confirm when an opponent reports. `/report` (works in servers and DMs) lists their open matches with Won / Lost / Draw buttons (best of three: Won 2-0, Won 2-1, Lost 1-2, Lost 0-2, Draw 1-1) and Confirm buttons; buttons run the site's own `report_result` / `confirm_result` as that player.
- Migration 0035: triggers fill `discord_outbox`; `bot_take`, `bot_matches`, `bot_report`, `bot_confirm` only work with `site_config.bot_secret` (readable only from the SQL Editor). pg_cron calls `/api/discord/tick` every 10 minutes, and actions that start rounds, lock decks or report send at once. `/api/discord/interactions` checks Discord's Ed25519 signature (`lib/discordVerify.ts`); messages are built in `lib/discordMessages.ts`, sent by `lib/discord.ts`.
- Vercel env: `DISCORD_BOT_TOKEN`, `DISCORD_APP_ID`, `DISCORD_PUBLIC_KEY`, `BOT_SECRET` (same text as `site_config.bot_secret`). Without them the bot does nothing. On its first run it registers `/report` and sets its picture to `public/bot-avatar.png` (the tab icon at 512px).

## Testing alone

- The creator can add **test bots** in setup. Bots don't open packs or build decks, the round never waits on them, a result reported against a bot is confirmed at once, and two bots' match gets a random winner.

## Players

- Every player picks a display name and a profile picture (any Magic card's art, chosen with the card search, like pack art) before using the site.

## Scryfall rules

- Card art is the **oldest available printing**. Query: `!"Name" game:paper -border:gold` with `unique=prints&order=released&dir=asc`, take the first result.
- Live search bar: type 3 or more letters, debounce about 600 ms, show card images with an "Add" button under each. Search with `name:"word"` per word and `game:paper not:reprint -border:gold`.
- Cache card data (name, image URLs, artist) in the database after the first lookup. Scryfall's image server can turn away part of a big burst of images, and browsers never retry a failed image, so `components/ImageRetry.tsx` (in the root layout) retries any failed Scryfall image a few times with growing waits. Do not call Scryfall on every page load.
- Be polite: at most 10 requests per second, send a descriptive `User-Agent` and an `Accept` header from server code.
- Show the artist credit when displaying cropped art. Check Wizards' Fan Content Policy before charging money for anything.
- `/terms` (public, linked from every footer, the home screen's small print and the sign-in page) says plainly: a free, non-commercial fan project that makes no money (no payments, ads, sponsors or donations), unofficial Fan Content under the Fan Content Policy (with its full notice), built with generative AI (code, design, sounds, text; never the card art), what data is kept and who sees it, and no guarantees. Keep it true when features change.

## Tech stack

- Next.js with TypeScript, deployed on Vercel
- Supabase (Postgres and auth) with row-level security
- GitHub repository

## Data model (starting point)

```
users, leagues (with settings), league_players,
cards, pack_types, pack_type_cards (rarity per card), pack_type_odds (guaranteed and weight per rarity),
opened_packs, pulls, decks, deck_cards,
matches (round, player_a, player_b, winner, confirmed)
```

A collection is all of a player's `pulls`. Standings are a count of confirmed wins.

## Rules that must hold

- **Pack opening happens on the server, in one transaction.** Check the player has packs left, roll, save the pulls, return them. A refresh or double-click must never give a second roll.
- Deck submission is validated on the server: minimum size, and no more copies of a card than the player pulled.
- Round state moves `setup, opening, building, playing, complete`. Reject actions that don't match the current state. Players may build and save decks during opening; a locked deck is final; the round moves to playing when every player has locked.
- Players cannot read each other's pools or decks early. Writes to pulls and results go through server code only.
- Pairings: shuffle and use a round-robin schedule so no one repeats an opponent within the opponents-per-round limit.
- The creator can fix a wrongly reported result.

## Build order (do one step at a time and test before moving on)

1. Port the pack designer and opener from `pack-workshop.html` into the app, still without logins, and import its JSON backup format.
2. Add logins, leagues and the full settings screen.
3. Save pack opening and collections per player, server side.
4. Deck builder with validation and locking.
5. Pairings, result reporting and confirmation, standings, and the win condition.
6. Invite flow and polish.

Write the pack roller as a plain function with tests first. Everything else depends on it.

## Backup format from the prototype

An array of pack objects:

```
{ name, size, cover: { art, artist } | undefined, colors: "WUBRG" subset | undefined,
  odds: { common: {g, w}, uncommon: {g, w}, rare: {g, w}, mythic: {g, w},
          upgrade: { chance, rare, mythic, rareSlots } | undefined },
  cards: [{ name, img, rarity }] }
```
