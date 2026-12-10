'use client';
import { useEffect, useRef, useState } from 'react';
import { RARITIES, freshPack, type Pack, type Rarity } from '@/lib/packs';
import { parseBackup } from '@/lib/backup';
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

export default function PackWorkshop() {
  const [packs, setPacks] = useState<Pack[]>([freshPack()]);
  const [cur, setCur] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [addAs, setAddAs] = useState<Rarity>('common');
  const [list, setList] = useState('');
  const [status, setStatus] = useState('');
  const [importing, setImporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) setPacks(parseBackup(saved));
    } catch {
      setStatus('Saved packs in this browser could not be read.');
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(packs));
    } catch {
      setStatus('Could not save in this browser. Download a backup.');
    }
  }, [packs, loaded]);

  const p = packs[Math.min(cur, packs.length - 1)];
  const update = (fn: (p: Pack) => Pack) => setPacks((all) => all.map((x, i) => (i === cur ? fn(x) : x)));
  const setOdds = (r: Rarity, k: 'g' | 'w', v: string) =>
    update((x) => ({ ...x, odds: { ...x.odds, [r]: { ...x.odds[r], [k]: Math.max(0, Number(v) || 0) } } }));

  const addCard = (c: Found) =>
    update((x) => (x.cards.some((y) => y.name === c.name) ? x : { ...x, cards: [...x.cards, { name: c.name, img: c.img, rarity: addAs }] }));

  const importList = async () => {
    const names = list.split('\n').map((s) => s.trim()).filter(Boolean);
    const packIndex = cur, rarity = addAs, failed: string[] = [], added: Pack['cards'] = [];
    setImporting(true);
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
    setPacks((all) =>
      all.map((x, i) => {
        if (i !== packIndex) return x;
        const cards = [...x.cards];
        for (const c of added) if (!cards.some((y) => y.name === c.name)) cards.push(c);
        return { ...x, cards };
      }),
    );
    setImporting(false);
    setList(failed.map((f) => f.replace(/ \([^()]*\)$/, '')).join('\n'));
    setStatus(failed.length ? 'Could not add: ' + failed.join(', ') : 'Cards added.');
  };

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(packs, null, 1)], { type: 'application/json' }));
    a.download = 'packs.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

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
      <h1>Pack workshop</h1>
      <section>
        <select aria-label="Pack" value={cur} onChange={(e) => setCur(+e.target.value)}>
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
            setPacks((all) => (all.length > 1 ? all.filter((_, i) => i !== cur) : [freshPack()]));
            setCur(0);
          }}
        >
          Delete pack
        </button>
        <p>
          <label>
            Name <input value={p.name} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} />
          </label>{' '}
          <label>
            Cards per pack{' '}
            <input
              type="number"
              min={1}
              value={p.size}
              onChange={(e) => update((x) => ({ ...x, size: Math.max(1, Math.floor(Number(e.target.value) || 1)) }))}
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
        <button onClick={importList} disabled={importing}>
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

      <Opener key={cur} pack={p} />

      <section>
        <button onClick={download}>Download backup</button>{' '}
        <label>
          Restore backup{' '}
          <input ref={fileInput} type="file" accept=".json,application/json" onChange={(e) => restore(e.target.files?.[0])} />
        </label>
      </section>
    </>
  );
}
