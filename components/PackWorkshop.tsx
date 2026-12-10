'use client';
import { useEffect, useRef, useState } from 'react';
import { freshPack, type Pack } from '@/lib/packs';
import { parseBackup } from '@/lib/backup';
import { downloadBackup } from '@/lib/download';
import PackEditor from './PackEditor';

export const BROWSER_KEY = 'packWorkshop'; // same key as the prototype

/** Sandbox for people who aren't signed in: packs saved only in this browser. */
export default function PackWorkshop() {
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
      if (!confirm(`Replace your ${packs.length} pack(s) with the ${d.length} in this backup?`)) return;
      setPacks(d);
      setCur(0);
      setStatus(`Restored ${d.length} pack(s).`);
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <>
      <PackEditor
        key={at}
        pack={p}
        update={(fn) => setPacks((all) => all.map((x, i) => (i === at ? fn(x) : x)))}
        top={
          <p>
            <select aria-label="Pack" value={at} onChange={(e) => setCur(+e.target.value)}>
              {packs.map((x, i) => (
                <option key={i} value={i}>
                  {x.name}
                </option>
              ))}
            </select>{' '}
            <button
              onClick={() => {
                setPacks((all) => [...all, freshPack()]);
                setCur(packs.length);
              }}
            >
              New pack
            </button>{' '}
            <button
              onClick={() => {
                if (!confirm('Delete this pack?')) return;
                setPacks((all) => (all.length > 1 ? all.filter((_, i) => i !== at) : [freshPack()]));
                setCur(0);
              }}
            >
              Delete pack
            </button>
          </p>
        }
      />
      <section>
        <button onClick={() => downloadBackup(packs)}>Download backup</button>{' '}
        <label>
          Restore backup <input ref={fileInput} type="file" accept=".json,application/json" onChange={(e) => restore(e.target.files?.[0])} />
        </label>
        <p role="status">{status}</p>
      </section>
    </>
  );
}
