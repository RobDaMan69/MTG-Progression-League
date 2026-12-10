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
- Step 3 must copy a league's chosen packs when it starts, so later edits to a pack don't
  change a league in progress.
- `/workshop` is the step 1 sandbox for signed-out visitors, saved in the browser. The home
  page offers to add those packs to your collection.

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
