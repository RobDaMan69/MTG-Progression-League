'use client';
import { useState } from 'react';
import type { Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import { craftCard } from '@/app/leagues/actions';

/**
 * Crafting, earned by losing every match last round: pick any rare or mythic
 * from a pack you've opened this round. It goes straight into your collection.
 */
export default function CraftPanel({
  leagueId,
  left,
  crafted,
  openedPacks,
  locked,
}: {
  leagueId: string;
  left: number;
  crafted: string[];
  /** League packs you've opened at least once this round. */
  openedPacks: Pack[];
  locked: boolean;
}) {
  const [packId, setPackId] = useState(openedPacks[0]?.id ?? '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const pack = openedPacks.find((p) => p.id === packId) ?? openedPacks[0];
  const choices = (pack?.cards ?? [])
    .filter((c) => c.rarity === 'rare' || c.rarity === 'mythic')
    .sort((a, b) => (a.rarity === b.rarity ? a.name.localeCompare(b.name) : a.rarity === 'mythic' ? -1 : 1));

  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Craft a card</h2>
      <p>
        You lost every match last round, so you can craft{' '}
        <strong>
          {left} {left === 1 ? 'card' : 'cards'}
        </strong>{' '}
        this round: any rare or mythic from a pack you’ve opened this round.
        {crafted.length > 0 && <> Crafted so far: {crafted.join(', ')}.</>}
      </p>
      {locked ? (
        <p className="muted">Your deck is locked, so crafting is closed for this round.</p>
      ) : left <= 0 ? null : !openedPacks.length ? (
        <p className="muted">Open a pack first. Then you can craft any rare or mythic from it.</p>
      ) : (
        <>
          {openedPacks.length > 1 && (
            <p>
              <label>
                From{' '}
                <select value={pack?.id} onChange={(e) => setPackId(e.target.value)}>
                  {openedPacks.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </p>
          )}
          {!choices.length && <p className="muted">“{pack?.name}” has no rares or mythics.</p>}
          <div className="grid">
            {choices.map((c) => (
              <div key={c.name}>
                <img src={c.img} alt={c.name} loading="lazy" />
                <div className={'tag ' + c.rarity}>{capitalize(c.rarity)}</div>
                <button
                  disabled={busy}
                  onClick={async () => {
                    if (!confirm(`Craft ${c.name}? It goes into your collection, and crafts can’t be undone.`)) return;
                    setBusy(true);
                    setMsg('');
                    const r = await craftCard(leagueId, pack!.id!, c.name);
                    setMsg(r.ok ? `Crafted ${c.name}. It’s in your collection.` : r.error);
                    setBusy(false);
                  }}
                >
                  Craft
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}
