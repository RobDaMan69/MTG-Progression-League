'use client';
import { useEffect, useState } from 'react';
import { RARITIES, type Rarity } from '@/lib/packs';

interface Found {
  name: string;
  img: string;
  art: string;
  artist: string;
}

/** Live card search: 3+ letters, ~600 ms debounce, via our own server route. */
export default function CardSearch({
  addAs,
  setAddAs,
  has,
  onAdd,
  onCover,
}: {
  addAs: Rarity;
  setAddAs: (r: Rarity) => void;
  has: (name: string) => boolean;
  onAdd: (c: Found) => void;
  onCover: (c: Found) => void;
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
        Search cards{' '}
        <input type="search" placeholder="Start typing a name" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>{' '}
      <label>
        Add as{' '}
        <select value={addAs} onChange={(e) => setAddAs(e.target.value as Rarity)}>
          {RARITIES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <p role="status">{found}</p>
      <div className="grid">
        {results.map((c) => (
          <div key={c.name}>
            <img src={c.img} alt={c.name} />
            <button onClick={() => onAdd(c)}>{has(c.name) ? 'Added' : 'Add'}</button>{' '}
            <button onClick={() => onCover(c)}>Use as pack art</button>
          </div>
        ))}
      </div>
    </>
  );
}
