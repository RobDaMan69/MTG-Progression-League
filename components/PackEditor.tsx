'use client';
import { useState } from 'react';
import { RARITIES, type Card, type Pack, type Rarity } from '@/lib/packs';
import PackWrapper from './PackWrapper';
import Opener from './Opener';
import CardSearch from './CardSearch';

/**
 * Edits one pack: name, size, cover art, odds, card list, and a test opener.
 * `update` applies a change to this pack; the parent decides where it's saved.
 * Remount (key) when switching to a different pack.
 */
export default function PackEditor({
  pack: p,
  update,
  top,
}: {
  pack: Pack;
  update: (fn: (p: Pack) => Pack) => void;
  top?: React.ReactNode;
}) {
  const [addAs, setAddAs] = useState<Rarity>('common');
  const [list, setList] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const setOdds = (r: Rarity, k: 'g' | 'w', v: string) =>
    update((x) => ({ ...x, odds: { ...x.odds, [r]: { ...x.odds[r], [k]: Math.max(0, Number(v) || 0) } } }));

  const importList = async () => {
    const names = list.split('\n').map((s) => s.trim()).filter(Boolean);
    const rarity = addAs, failed: string[] = [], added: Card[] = [];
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
    update((x) => {
      const cards = [...x.cards];
      for (const c of added) if (!cards.some((y) => y.name === c.name)) cards.push(c);
      return { ...x, cards };
    });
    setBusy(false);
    setList(failed.map((f) => f.replace(/ \([^()]*\)$/, '')).join('\n'));
    setStatus(failed.length ? 'Could not add: ' + failed.join(', ') : 'Cards added.');
  };

  return (
    <>
      <section>
        {top}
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
        <div className="grid">
          <PackWrapper pack={p} />
        </div>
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
          onAdd={(c) =>
            update((x) =>
              x.cards.some((y) => y.name === c.name) ? x : { ...x, cards: [...x.cards, { name: c.name, img: c.img, rarity: addAs }] },
            )
          }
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
          {p.cards.map((c) => (
            <div key={c.name}>
              <img src={c.img} alt={c.name} loading="lazy" />
              <select
                aria-label={'Rarity of ' + c.name}
                value={c.rarity}
                onChange={(e) =>
                  update((x) => ({
                    ...x,
                    cards: x.cards.map((y) => (y.name === c.name ? { ...y, rarity: e.target.value as Rarity } : y)),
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
                onClick={() => update((x) => ({ ...x, cards: x.cards.filter((y) => y.name !== c.name) }))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </section>

      <Opener pack={p} />
    </>
  );
}
