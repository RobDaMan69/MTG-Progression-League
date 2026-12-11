'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { freshPack, WORKSHOP_COUNT_COOKIE, type Pack } from '@/lib/packs';
import { parseBackup } from '@/lib/backup';
import { downloadBackup } from '@/lib/download';
import { createMasterPack, savePackType } from '@/app/packs/actions';
import { BROWSER_KEY } from './PackWorkshop';
import PackWrapper from './PackWrapper';

/** Your pack collection: open a pack to edit it, make new ones, import old ones. */
export default function PackLibrary({ packs, browserCount = 0 }: { packs: Pack[]; browserCount?: number }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [browserPacks, setBrowserPacks] = useState<Pack[]>([]);
  // From the workshop's cookie, read on the server, so the banner is there from the first paint.
  const [showBrowser, setShowBrowser] = useState(browserCount > 0);
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(BROWSER_KEY);
      const found = raw ? parseBackup(raw).filter((p) => p.cards.length || p.cover) : [];
      setBrowserPacks(found);
      // Packs saved before the workshop kept a count cookie: note it now (shown once, then from the server).
      if (found.length && !browserCount) {
        document.cookie = `${WORKSHOP_COUNT_COOKIE}=${found.length}; path=/; max-age=31536000; samesite=lax`;
        setShowBrowser(true);
      }
    } catch {}
  }, []);

  const add = async (incoming: Pack[]) => {
    setBusy(true);
    let done = 0;
    for (const p of incoming) {
      setMsg(`Saving pack ${done + 1} of ${incoming.length}…`);
      const r = await savePackType(null, p);
      if (!r.ok) {
        setMsg(`Could not save “${p.name}”: ${r.error}`);
        break;
      }
      done++;
    }
    if (done === incoming.length) setMsg(`Added ${done} pack(s).`);
    setBusy(false);
    router.refresh();
    return done === incoming.length;
  };

  const newPack = async () => {
    setBusy(true);
    const r = await savePackType(null, freshPack());
    if (r.ok) router.push(`/packs/${r.id}`);
    else {
      setMsg(r.error);
      setBusy(false);
    }
  };

  return (
    <>
      <div className="grid">
        {packs.map((p) => (
          <Link key={p.id} href={`/packs/${p.id}`} className="packlink" title={`Edit ${p.name}`}>
            <PackWrapper pack={p} />
            <span className="muted">
              {p.master ? 'Every card from your packs · ' : ''}
              {p.size} per pack · {p.cards.length} cards
            </span>
          </Link>
        ))}
      </div>
      {!packs.length && <p>You haven’t made any packs yet.</p>}
      <p>
        <button onClick={newPack} disabled={busy}>
          New pack
        </button>{' '}
        {packs.length > 0 && !packs.some((p) => p.master) && (
          <button
            disabled={busy}
            title="A pack with one copy of every card from all your packs, kept up to date"
            onClick={async () => {
              setBusy(true);
              const r = await createMasterPack();
              if (r.ok) router.push(`/packs/${r.id}`);
              else {
                setMsg(r.error);
                setBusy(false);
              }
            }}
          >
            Make a Master Pack
          </button>
        )}
      </p>
      {showBrowser && (
        <p>
          This browser has {browserCount || browserPacks.length} pack{(browserCount || browserPacks.length) === 1 ? '' : 's'} from the pack workshop.{' '}
          <button
            disabled={busy || !browserPacks.length}
            onClick={async () => {
              if (await add(browserPacks)) setShowBrowser(false);
            }}
          >
            Add them to your collection
          </button>
        </p>
      )}
      <p>
        <button onClick={() => downloadBackup(packs)} disabled={!packs.length}>
          Download all as a backup
        </button>{' '}
        <label>
          Add packs from a backup{' '}
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                await add(parseBackup(await f.text()));
              } catch (err: any) {
                setMsg(err.message);
              } finally {
                if (fileInput.current) fileInput.current.value = '';
              }
            }}
          />
        </label>
      </p>
      <p role="status">{msg}</p>
    </>
  );
}
