'use client';
import { useEffect, useState } from 'react';
import { RARITIES, type Rarity } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';

interface Found {
  name: string;
  img: string;
  art: string;
  artist: string;
}

/**
 * Live card search: 3+ letters, ~600 ms debounce, via our own server route.
 * With `onAdd` it adds cards (as the chosen rarity); with `onCover` it can set the pack art.
 */
export default function CardSearch({
  label = 'Search cards',
  addAs,
  setAddAs,
  has,
  onAdd,
  onCover,
  small,
}: {
  label?: string;
  addAs?: Rarity;
  setAddAs?: (r: Rarity) => void;
  has?: (name: string) => boolean;
  onAdd?: (c: Found) => void;
  onCover?: (c: Found) => void;
  /** Smaller result images, for the pack art search. */
  small?: boolean;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Found[]>([]);
  const [found, setFound] = useState('');

  useEffect(() => {
    setResults([]);
    setFound('');
    const term = q.replace(/[":()!]/g, ' ').trim();
    if (term.length < 3) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setFound('Searching');
      try {
        const res = await fetch('/api/scryfall/search?q=' + encodeURIComponent(term), { signal: ctrl.signal });
        if (!res.ok) throw new Error();
        const list: Found[] = await res.json();
        setResults(list);
        setFound(list.length ? '' : 'No cards found.');
      } catch {
        if (!ctrl.signal.aborted) setFound('Search failed. Wait a moment and type again.');
      }
    }, 600);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  return (
    <>
      <label>
        {label}{' '}
        <input type="search" placeholder="Start typing a name" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>{' '}
      {onAdd && addAs && setAddAs && (
        <label>
          Add as{' '}
          <select value={addAs} onChange={(e) => setAddAs(e.target.value as Rarity)}>
            {RARITIES.map((r) => (
              <option key={r} value={r}>
                {capitalize(r)}
              </option>
            ))}
          </select>
        </label>
      )}
      <p role="status">{found}</p>
      <div className={small ? 'grid small' : 'grid'}>
        {results.map((c) => (
          <div key={c.name}>
            <img src={c.img} alt={c.name} loading="lazy" decoding="async" />
            {onAdd && <button onClick={() => onAdd(c)}>{has?.(c.name) ? 'Added' : 'Add'}</button>}{' '}
            {onCover && <button onClick={() => onCover(c)}>{onAdd ? 'Use as pack art' : 'Use this art'}</button>}
          </div>
        ))}
      </div>
    </>
  );
}
