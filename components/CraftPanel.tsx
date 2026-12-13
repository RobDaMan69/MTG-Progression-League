'use client';
import { ask } from '@/lib/ask';
import { useState } from 'react';
import type { Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import { useRouter } from 'next/navigation';
import { craftCard } from '@/app/leagues/actions';
import type { Card } from '@/lib/packs';
import CraftStage from './opening/CraftStage';

/**
 * Crafting, earned by losing every match last round: once you've opened all
 * your packs, pick any rare from one of them (not the Master Pack). It goes
 * straight into your collection.
 */
export default function CraftPanel({
  leagueId,
  left,
  crafted,
  openedPacks,
  locked,
  packsLeft,
}: {
  leagueId: string;
  left: number;
  crafted: string[];
  /** League packs you've opened at least once this round. */
  openedPacks: Pack[];
  locked: boolean;
  /** Packs still to open this round: crafting waits until this is 0. */
  packsLeft: number;
}) {
  const [packId, setPackId] = useState(openedPacks[0]?.id ?? '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [forging, setForging] = useState<Card | null>(null);
  const router = useRouter();
  const pack = openedPacks.find((p) => p.id === packId) ?? openedPacks[0];
  const choices = (pack?.cards ?? [])
    .filter((c) => c.rarity === 'rare')
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section id="craft" className="craftpanel">
      <h2 style={{ marginTop: 0 }}>Craft a card</h2>
      <p>
        You lost every match last round, so you can craft{' '}
        <strong>
          {left} {left === 1 ? 'card' : 'cards'}
        </strong>{' '}
        this round: any rare from a pack you open this round, once you’ve opened them all.
        {crafted.length > 0 && <> Crafted so far: {crafted.join(', ')}.</>}
      </p>
      {locked ? (
        <p className="muted">Your deck is locked, so crafting is closed for this round.</p>
      ) : left <= 0 ? null : packsLeft > 0 || !openedPacks.length ? (
        <p className="muted">
          Open your {packsLeft > 0 ? `${packsLeft} remaining pack${packsLeft === 1 ? '' : 's'}` : 'packs'} first. Then you can
          craft any rare from the packs you opened.
        </p>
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
          {!choices.length && <p className="muted">“{pack?.name}” has no rares.</p>}
          <div className="grid">
            {choices.map((c) => (
              <div key={c.name}>
                <img src={c.img} alt={c.name} loading="lazy" />
                <div className={'tag ' + c.rarity}>{capitalize(c.rarity)}</div>
                <button
                  disabled={busy}
                  onClick={async () => {
                    if (!(await ask({ title: `Craft ${c.name}?`, body: 'It goes into your collection. A craft can’t be undone.', ok: 'Craft' }))) return;
                    setBusy(true);
                    setMsg('');
                    setForging(c);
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
      {forging && (
        <CraftStage
          card={forging}
          craft={async () => {
            const r = await craftCard(leagueId, pack!.id!, forging.name);
            return r.ok ? { ok: true } : { ok: false, error: r.error };
          }}
          onClose={(crafted) => {
            if (crafted) setMsg(`Crafted ${forging.name}. It’s in your collection.`);
            setForging(null);
            setBusy(false);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
