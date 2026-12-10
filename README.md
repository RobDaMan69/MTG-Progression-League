# Progression League

See `CLAUDE.md` for the full brief. `pack-workshop.html` is the original prototype.

## Step 1 (done): pack designer and opener

- `lib/roll.ts`: the pack roller, a plain function. Tests in `tests/roll.test.ts`.
- `lib/backup.ts`: reads the prototype's JSON backup format.
- `lib/scryfall.ts` + `app/api/scryfall/*`: all Scryfall calls go through the server
  (User-Agent and Accept headers, at most 10 requests/second, in-memory cache for now).
- `components/`: the workshop UI, ported from the prototype.

Packs are still saved in the browser (same storage key as the prototype, so packs
made there carry over when opened on the same site). Logins and the database come in step 2.

## Run it

```bash
npm install
npm test
npm run dev
```

Then open http://localhost:3000.
