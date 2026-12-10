'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RARITIES, freshPack, type Card, type Pack, type Rarity } from '@/lib/packs';
import { parseBackup } from '@/lib/backup';
import { deletePackType, savePackType } from '@/app/leagues/actions';
import PackWrapper from './PackWrapper';
import Opener from './Opener';
import CardSearch from './CardSearch';

const KEY = 'packWorkshop'; // same key as the prototype, so its saved packs carry over

interface Found {
  name: string;
  img: string;
  art: string;
  artist: string;
}

/**
 * The pack designer. Two modes:
 * - no leagueId: a sandbox saved in this browser (step 1 behaviour);
 * - leagueId: the league's pack types, saved to the database as you edit.
 */
export default function PackWorkshop({ leagueId, initialPacks }: { leagueId?: string; initialPacks?: Pack[] }) {
  const online = !!leagueId;
  const [packs, setPacks] = useState<Pack[]>(initialPacks ?? [freshPack()]);
  const [cur, setCur] = useState(0);
  const [loaded, setLoaded] = useState(online);
  const [addAs, setAddAs] = useState<Rarity>('common');
  const [list, setList] = useState('');
  const [status, setStatus] = useState('');
  const [saveState, setSaveState] = useState('');
  const [busy, setBusy] = useState(false);
  const [browserPacks, setBrowserPacks] = useState<Pack[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  // ---- persistence: browser (sandbox)
  useEffect(() => {
    let saved: Pack[] = [];
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) saved = parseBackup(raw);
    } catch {
      if (!online) setStatus('Saved packs in this browser could not be read.');
    }
    if (online) setBrowserPacks(saved.filter((p) => p.cards.length || p.cover));
    else {
      if (saved.length) setPacks(saved);
      setLoaded(true);
    }
  }, [online]);

  useEffect(() => {
    if (online || !loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(packs));
    } catch {
      setStatus('Could not save in this browser. Download a backup.');
    }
  }, [packs, loaded, online]);

  // ---- persistence: database (league). Edits are saved ~0.8 s after you stop.
  const packsRef = useRef(packs);
  packsRef.current = packs;
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);

  const saveNow = useCallback(
    (id: string) => {
      pending.current++;
      setSaveState('Saving…');
      queue.current = queue.current.then(async () => {
        const pack = packsRef.current.find((p) => p.id === id);
        const r = pack ? await savePackType(leagueId!, id, pack) : { ok: true as const };
        pending.current--;
        if (!r.ok) setSaveState('Not saved: ' + r.error);
        else if (!pending.current) setSaveState('All changes saved.');
      });
    },
    [leagueId],
  );

  const scheduleSave = useCallback(
    (id: string | undefined) => {
      if (!online || !id) return;
      clearTimeout(timers.current.get(id));
      setSaveState('Unsaved changes…');
      timers.current.set(
        id,
        setTimeout(() => {
          timers.current.delete(id);
          saveNow(id);
        }, 800),
      );
    },
    [online, saveNow],
  );

  useEffect(() => {
    if (!online) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (timers.current.size || pending.current) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [online]);

  // ---- editing
  const p: Pack | undefined = packs[Math.min(cur, packs.length - 1)];
  const changePack = (index: number, fn: (p: Pack) => Pack) => {
    setPacks((all) => all.map((x, i) => (i === index ? fn(x) : x)));
    scheduleSave(packsRef.current[index]?.id);
  };
  const update = (fn: (p: Pack) => Pack) => changePack(cur, fn);
  const setOdds = (r: Rarity, k: 'g' | 'w', v: string) =>
    update((x) => ({ ...x, odds: { ...x.odds, [r]: { ...x.odds[r], [k]: Math.max(0, Number(v) || 0) } } }));

  const addCard = (c: Found) =>
    update((x) =>
      x.cards.some((y) => y.name === c.name) ? x : { ...x, cards: [...x.cards, { name: c.name, img: c.img, rarity: addAs }] },
    );

  /** Add packs at the end; in a league, each one is saved first to get its id. */
  const appendPacks = async (incoming: Pack[]) => {
    if (!online) {
      setPacks((all) => [...all, ...incoming]);
      return true;
    }
    setBusy(true);
    const added: Pack[] = [];
    for (const [i, pk] of incoming.entries()) {
      setSaveState(`Saving pack ${i + 1} of ${incoming.length}…`);
      const r = await savePackType(leagueId!, null, pk);
      if (!r.ok) {
        setSaveState(`Could not save “${pk.name}”: ${r.error}`);
        break;
      }
      added.push({ ...pk, id: r.id });
    }
    setPacks((all) => [...all, ...added]);
    setBusy(false);
    if (added.length === incoming.length) setSaveState('All changes saved.');
    return added.length > 0;
  };

  const newPack = async () => {
    const at = packs.length;
    if (await appendPacks([freshPack()])) setCur(at);
  };

  const deletePack = async () => {
    if (!p || !confirm(`Delete the pack “${p.name}”?`)) return;
    if (online && p.id) {
      clearTimeout(timers.current.get(p.id));
      timers.current.delete(p.id);
      const r = await deletePackType(leagueId!, p.id);
      if (!r.ok) return setSaveState('Not deleted: ' + r.error);
    }
    const at = cur;
    setPacks((all) => {
      const rest = all.filter((_, i) => i !== at);
      return rest.length || online ? rest : [freshPack()];
    });
    setCur(0);
  };

  const importList = async () => {
    const names = list.split('\n').map((s) => s.trim()).filter(Boolean);
    const packIndex = cur, rarity = addAs, failed: string[] = [], added: Card[] = [];
    setBusy(true);
    for (const [i, n] of names.entries()) {
      setStatus(`Looking up ${i + 1} of ${names.length}`);
      try {
        const res = await fetch('/api/scryfall/oldest?name=' + encodeURIComponent(n));
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? 'error ' + res.status);
        added.push({ name: body.name, img: body.img, rarity });
      } catch (e: any) {
        failed.push(`${n} (${e.message})`);
      }
    }
    changePack(packIndex, (x) => {
      const cards = [...x.cards];
      for (const c of added) if (!cards.some((y) => y.name === c.name)) cards.push(c);
      return { ...x, cards };
    });
    setBusy(false);
    setList(failed.map((f) => f.replace(/ \([^()]*\)$/, '')).join('\n'));
    setStatus(failed.length ? 'Could not add: ' + failed.join(', ') : 'Cards added.');
  };

  const download = () => {
    const a = document.createElement('a');
    const plain = packs.map(({ id, ...rest }) => rest);
    a.href = URL.createObjectURL(new Blob([JSON.stringify(plain, null, 1)], { type: 'application/json' }));
    a.download = 'packs.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const d = parseBackup(await file.text());
      if (online) {
        if (await appendPacks(d)) setStatus(`Added ${d.length} pack(s) from the backup.`);
      } else {
        if (!confirm(`Replace your ${packs.length} pack(s) with the ${d.length} in this backup?`)) return;
        setPacks(d);
        setCur(0);
        setStatus(`Restored ${d.length} pack(s).`);
      }
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const copyFromBrowser = async () => {
    if (await appendPacks(browserPacks)) {
      setStatus(`Copied ${browserPacks.length} pack(s) from this browser.`);
      setBrowserPacks([]);
    }
  };

  const backupSection = (
    <section>
      {online && browserPacks.length > 0 && (
        <p>
          This browser has {browserPacks.length} pack(s) from the pack workshop ({browserPacks.map((x) => x.name).join(', ')}).{' '}
          <button onClick={copyFromBrowser} disabled={busy}>
            Copy them into this league
          </button>
        </p>
      )}
      <button onClick={download} disabled={!packs.length}>
        Download backup
      </button>{' '}
      <label>
        {online ? 'Add packs from a backup' : 'Restore backup'}{' '}
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          onChange={(e) => restore(e.target.files?.[0])}
          disabled={busy}
        />
      </label>
    </section>
  );

  if (!p)
    return (
      <>
        <section>
          <p>This league has no pack types yet.</p>
          <button onClick={newPack} disabled={busy}>
            New pack
          </button>
          <p role="status">{saveState}</p>
        </section>
        {backupSection}
      </>
    );

  return (
    <>
      <section>
        <select aria-label="Pack" value={cur} onChange={(e) => setCur(+e.target.value)}>
          {packs.map((x, i) => (
            <option key={x.id ?? i} value={i}>
              {x.name}
            </option>
          ))}
        </select>{' '}
        <button onClick={newPack} disabled={busy}>
          New pack
        </button>{' '}
        <button onClick={deletePack} disabled={busy}>
          Delete pack
        </button>
        {online && (
          <span className="muted" role="status">
            {' '}
            {saveState}
          </span>
        )}
        <p>
          <label>
            Name <input value={p.name} maxLength={60} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} />
          </label>{' '}
          <label>
            Cards per pack{' '}
            <input
              type="number"
              min={1}
              max={100}
              value={p.size}
              onChange={(e) =>
                update((x) => ({ ...x, size: Math.min(100, Math.max(1, Math.floor(Number(e.target.value) || 1))) }))
              }
            />
          </label>
        </p>
        <PackWrapper pack={p} />
        <p>To set the pack art, search for a card below and click “Use as pack art”.</p>
        <table>
          <tbody>
            <tr>
              <th>Rarity</th>
              <th>Guaranteed</th>
              <th>Weight</th>
              <th>Cards</th>
            </tr>
            {RARITIES.map((r) => (
              <tr key={r}>
                <td>{r}</td>
                {(['g', 'w'] as const).map((k) => (
                  <td key={k}>
                    <input
                      type="number"
                      min={0}
                      aria-label={r + (k === 'g' ? ' guaranteed' : ' weight')}
                      value={p.odds[r][k]}
                      onChange={(e) => setOdds(r, k, e.target.value)}
                    />
                  </td>
                ))}
                <td>{p.cards.filter((c) => c.rarity === r).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>“Guaranteed” cards come first. The remaining cards pick a rarity using the weights.</p>
      </section>

      <section>
        <CardSearch
          addAs={addAs}
          setAddAs={setAddAs}
          has={(name) => p.cards.some((c) => c.name === name)}
          onAdd={addCard}
          onCover={(c) => update((x) => ({ ...x, cover: { art: c.art, artist: c.artist } }))}
        />
        <hr />
        <label htmlFor="list">Card names, one per line</label>
        <textarea
          id="list"
          rows={6}
          placeholder={'Savannah Lions\nLightning Bolt'}
          value={list}
          onChange={(e) => setList(e.target.value)}
        />
        <button onClick={importList} disabled={busy}>
          Add cards
        </button>
        <p role="status">{status}</p>
        <div className="grid">
          {p.cards.map((c, i) => (
            <div key={c.name}>
              <img src={c.img} alt={c.name} loading="lazy" />
              <select
                aria-label={'Rarity of ' + c.name}
                value={c.rarity}
                onChange={(e) =>
                  update((x) => ({
                    ...x,
                    cards: x.cards.map((y, j) => (j === i ? { ...y, rarity: e.target.value as Rarity } : y)),
                  }))
                }
              >
                {RARITIES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>{' '}
              <button
                aria-label={'Remove ' + c.name}
                onClick={() => update((x) => ({ ...x, cards: x.cards.filter((_, j) => j !== i) }))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </section>

      <Opener key={p.id ?? cur} pack={p} />
      {backupSection}
    </>
  );
}
