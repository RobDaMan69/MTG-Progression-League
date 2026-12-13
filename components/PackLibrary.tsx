'use client';
import { ask } from '@/lib/ask';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { freshPack, WORKSHOP_COUNT_COOKIE, type Pack } from '@/lib/packs';
import { parseBackup } from '@/lib/backup';
import { downloadBackup } from '@/lib/download';
import { deletePackType, exportMyPacks, savePackType } from '@/app/packs/actions';
import { BROWSER_KEY } from './PackWorkshop';
import PackTile from './PackTile';

/** Your pack collection: open a pack to edit it, make new ones, import old ones. */
export default function PackLibrary({ packs, browserCount = 0 }: { packs: Pack[]; browserCount?: number }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [browserPacks, setBrowserPacks] = useState<Pack[]>([]);
  const [gone, setGone] = useState<Set<string>>(new Set());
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

  const remove = async (p: Pack) => {
    if (!(await ask({ title: `Delete “${p.name}”?`, body: 'It also leaves your cases, and leagues that haven’t started lose it.', ok: 'Delete', danger: true }))) return;
    setGone((g) => new Set(g).add(p.id!));
    const r = await deletePackType(p.id!);
    if (r.ok) {
      setMsg(`Deleted “${p.name}”.`);
      router.refresh();
    } else {
      setGone((g) => {
        const n = new Set(g);
        n.delete(p.id!);
        return n;
      });
      setMsg(`Could not delete “${p.name}”: ${r.error}`);
    }
  };

  const shown = packs.filter((p) => !gone.has(p.id!));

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
    <section>
      <h2>
        Your packs<span className="side">{shown.length}</span>
      </h2>
      {showBrowser && (
        <div className="banner">
          <span>
            This browser has {browserCount || browserPacks.length} pack{(browserCount || browserPacks.length) === 1 ? '' : 's'} from the
            pack workshop.
          </span>
          <button
            className="small"
            disabled={busy || !browserPacks.length}
            onClick={async () => {
              if (await add(browserPacks)) setShowBrowser(false);
            }}
          >
            Add to collection
          </button>
        </div>
      )}
      <div className="shelf">
        <button className="raw newtile" onClick={newPack} disabled={busy}>
          <span className="plus" aria-hidden>
            +
          </span>
          New pack
        </button>
        {shown.map((p) => (
          <div key={p.id} className="packslot">
            <PackTile pack={p} href={`/packs/${p.id}`} title={`Edit ${p.name}`} />
            <button className="raw tiledel" onClick={() => remove(p)} title={`Delete ${p.name}`} aria-label={`Delete ${p.name}`}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                <path d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h1.5v-8H10zm3.5 0v8H15v-8h-1.5z" fill="currentColor" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      <div className="toolstrip">
        <button
          className="ghost small"
          disabled={busy || !packs.length}
          onClick={async () => {
            setBusy(true);
            setMsg('Preparing the backup…');
            try {
              downloadBackup(await exportMyPacks());
              setMsg('');
            } catch {
              setMsg('Could not make the backup. Try again.');
            }
            setBusy(false);
          }}
        >
          Download backup
        </button>
        <label className={'button ghost small' + (busy ? ' off' : '')}>
          Import backup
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
        <span className="status" role="status">
          {msg}
        </span>
      </div>
    </section>
  );
}
