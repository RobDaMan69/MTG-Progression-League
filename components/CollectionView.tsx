'use client';
import { useMemo, useState } from 'react';
import { RARITIES, type Rarity } from '@/lib/packs';
import type { CollectionCard, OpenedPack } from '@/lib/collection';

const COLORS: [string, string][] = [
  ['W', 'White'],
  ['U', 'Blue'],
  ['B', 'Black'],
  ['R', 'Red'],
  ['G', 'Green'],
  ['C', 'Colorless'],
  ['M', 'Multicolor'],
];
const TYPES = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land', 'Battle'];
const SORTS = {
  newest: 'Newest first',
  name: 'Name',
  cmc: 'Mana cost',
  rarity: 'Rarity',
} as const;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export default function CollectionView({
  cards,
  packs,
  pick,
  used,
}: {
  cards: CollectionCard[];
  packs?: OpenedPack[];
  /** Deck builder: click a card to add one copy. */
  pick?: (c: CollectionCard) => void;
  /** Deck builder: copies of each card already in the deck. */
  used?: Record<string, number>;
}) {
  const [q, setQ] = useState('');
  const [rarity, setRarity] = useState<Rarity | ''>('');
  const [colors, setColors] = useState<string[]>([]);
  const [type, setType] = useState('');
  const [sort, setSort] = useState<keyof typeof SORTS>('newest');

  const total = cards.reduce((n, c) => n + c.count, 0);
  const counts = Object.fromEntries(RARITIES.map((r) => [r, cards.filter((c) => c.rarity === r).reduce((n, c) => n + c.count, 0)]));

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = cards.filter(
      (c) =>
        (!needle || c.name.toLowerCase().includes(needle)) &&
        (!rarity || c.rarity === rarity) &&
        (!type || c.type_line.includes(type)) &&
        (!colors.length ||
          colors.some((k) => (k === 'C' ? c.colors.length === 0 : k === 'M' ? c.colors.length > 1 : c.colors.includes(k)))),
    );
    const byName = (a: CollectionCard, b: CollectionCard) => a.name.localeCompare(b.name);
    return list.sort(
      sort === 'name'
        ? byName
        : sort === 'cmc'
          ? (a, b) => a.cmc - b.cmc || byName(a, b)
          : sort === 'rarity'
            ? (a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || byName(a, b)
            : (a, b) => b.latest - a.latest,
    );
  }, [cards, q, rarity, colors, type, sort]);

  if (!cards.length) return <section>No cards yet. Packs you open show up here.</section>;
  const left = (c: CollectionCard) => c.count - (used?.[c.name] ?? 0);

  return (
    <>
      <section className="coll">
        <h2>
          {pick ? 'Your cards' : 'Collection'}
          <span className="side">
            {total} card{total === 1 ? '' : 's'}{packs ? ` · ${packs.length} pack${packs.length === 1 ? '' : 's'}` : ''}
          </span>
        </h2>
        <div className="rcounts">
          {RARITIES.filter((r) => counts[r]).map((r) => (
            <span key={r} className={'rc ' + r}>
              <b>{counts[r]}</b> {r}
            </span>
          ))}
        </div>
        <div className="toolbar">
          <input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search names" />
          <select value={rarity} onChange={(e) => setRarity(e.target.value as Rarity | '')} aria-label="Rarity">
            <option value="">Any rarity</option>
            {RARITIES.map((r) => (
              <option key={r} value={r}>
                {capital(r)}
              </option>
            ))}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Card type">
            <option value="">Any type</option>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} aria-label="Sort">
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <span className="mana" role="group" aria-label="Colours">
            {COLORS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={'raw pip ' + k}
                aria-pressed={colors.includes(k)}
                title={label}
                aria-label={label}
                onClick={() => setColors((cs) => (cs.includes(k) ? cs.filter((x) => x !== k) : [...cs, k]))}
              />
            ))}
          </span>
          <span className="shown muted">{shown.length < cards.length ? `${shown.length} of ${cards.length}` : ''}</span>
        </div>
        <div className="grid">
          {shown.map((c) =>
            pick ? (
              <button
                key={c.name}
                className={'owned pick' + (left(c) <= 0 ? ' spent' : '')}
                disabled={left(c) <= 0}
                onClick={() => pick(c)}
                title={left(c) > 0 ? `Add ${c.name} to your deck` : `All your copies of ${c.name} are in your deck`}
              >
                <img src={c.img} alt={c.name} loading="lazy" />
                <span className="count">
                  {left(c)}/{c.count}
                </span>
              </button>
            ) : (
              <div key={c.name} className="owned">
                <img src={c.img} alt={c.name} loading="lazy" />
                {c.count > 1 && <span className="count">×{c.count}</span>}
                <div className={'tag ' + c.rarity}>{capital(c.rarity)}</div>
              </div>
            ),
          )}
        </div>
      </section>
      {packs && (
      <section className="openedpacks">
        <h2>
          Opened packs<span className="side">{packs.length}</span>
        </h2>
        {packs.map((p) => (
          <details key={p.id}>
            <summary>
              <span className="tagchip">R{p.round}</span> {p.name}
              <span className="muted"> · {new Date(p.opened_at).toLocaleDateString()}</span>
            </summary>
            <div className="grid">
              {p.cards.map((c, i) => (
                <div key={i}>
                  <img src={c.img} alt={c.name} loading="lazy" />
                  <div className={'tag ' + c.rarity}>{capital(c.rarity)}</div>
                </div>
              ))}
            </div>
          </details>
        ))}
      </section>
      )}
    </>
  );
}
