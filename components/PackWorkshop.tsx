'use client';
import { ask } from '@/lib/ask';
import { useEffect, useRef, useState } from 'react';
import { freshPack, WORKSHOP_COUNT_COOKIE, type Pack } from '@/lib/packs';
import PackEditorSkeleton from './PackEditorSkeleton';
import { parseBackup } from '@/lib/backup';
import { downloadBackup } from '@/lib/download';
import PackEditor from './PackEditor';

const COUNT_COOKIE = WORKSHOP_COUNT_COOKIE;
export const BROWSER_KEY = 'packWorkshop'; // same key as the prototype

/** Sandbox for people who aren't signed in: packs saved only in this browser. */
export default function PackWorkshop({ count = 1 }: { count?: number }) {
  const [packs, setPacks] = useState<Pack[]>([freshPack()]);
  const [cur, setCur] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(BROWSER_KEY);
      if (raw) setPacks(parseBackup(raw));
    } catch {
      setStatus('Saved packs in this browser could not be read.');
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(BROWSER_KEY, JSON.stringify(packs));
      // How many packs this browser holds, for the server to lay out pages before they load (no jumps).
      document.cookie = `${COUNT_COOKIE}=${packs.filter((p) => p.cards.length || p.cover).length}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      setStatus('Could not save in this browser. Download a backup.');
    }
  }, [packs, loaded]);

  const at = Math.min(cur, packs.length - 1);
  const p = packs[at];

  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const d = parseBackup(await file.text());
      if (!(await ask({ title: 'Restore this backup?', body: `Your ${packs.length} workshop pack${packs.length === 1 ? '' : 's'} will be replaced by the ${d.length} in the backup.`, ok: 'Replace' }))) return;
      setPacks(d);
      setCur(0);
      setStatus(`Restored ${d.length} pack(s).`);
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  if (!loaded) return <WorkshopSkeleton count={count} />;

  return (
    <>
      <div className="ws-tabs" role="tablist" aria-label="Your packs">
        {packs.map((x, i) => (
          <button key={i} role="tab" aria-selected={i === at} className="ws-tab" onClick={() => setCur(i)}>
            <span className="ws-name">{x.name || 'New pack'}</span>
            <span className="ws-n">{x.cards.length}</span>
          </button>
        ))}
        <button
          className="ws-tab ws-new"
          onClick={() => {
            setPacks((all) => [...all, freshPack()]);
            setCur(packs.length);
          }}
        >
          + New pack
        </button>
      </div>
      <PackEditor
        key={at}
        pack={p}
        update={(fn) => setPacks((all) => all.map((x, i) => (i === at ? fn(x) : x)))}
        top={
          <>
            <span className="muted">Saved in this browser.</span>
            <span className="pe-spacer" />
            <button
              className="danger small"
              onClick={async () => {
                if (!(await ask({ title: `Delete “${p.name}”?`, ok: 'Delete', danger: true }))) return;
                setPacks((all) => (all.length > 1 ? all.filter((_, i) => i !== at) : [freshPack()]));
                setCur(0);
              }}
            >
              Delete pack
            </button>
          </>
        }
      />
      <section className="ws-backup">
        <div>
          <h2>Backup</h2>
          <p className="muted">
            Download a backup to keep your packs safe or move them to another browser. Restoring replaces every pack here.
          </p>
          <p role="status">{status}</p>
        </div>
        <div className="pe-row">
          <button onClick={() => downloadBackup(packs)}>Download backup</button>
          <button onClick={() => fileInput.current?.click()}>Restore backup</button>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept=".json,application/json"
            aria-label="Backup file"
            onChange={(e) => restore(e.target.files?.[0])}
          />
        </div>
      </section>
    </>
  );
}

/** Same boxes as the workshop, shown until this browser's packs are read (no jumps). */
function WorkshopSkeleton({ count }: { count: number }) {
  return (
    <div aria-busy="true" aria-label="Loading your packs">
      <div className="ws-tabs">
        {Array.from({ length: Math.max(1, count) }, (_, i) => (
          <span key={i} className="ws-tab sk" />
        ))}
        <span className="ws-tab ws-new">+ New pack</span>
      </div>
      <PackEditorSkeleton
        bar={
          <>
            <span className="muted">Saved in this browser.</span>
            <span className="pe-spacer" />
            <span className="sk sk-button" style={{ width: 120, height: 30, margin: 0 }} />
          </>
        }
      />
    </div>
  );
}
