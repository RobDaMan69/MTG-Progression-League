'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import { openPack } from '@/app/leagues/actions';
import Opener from './Opener';
import PackWrapper from './PackWrapper';

/** Choose a pack, rip it open. The server decides what's inside. */
export default function OpenPacks({
  leagueId,
  round,
  packs,
  opened: openedAtStart,
  allowed,
  perType: perTypeAtStart,
  maxPerType,
  master,
}: {
  leagueId: string;
  round: number;
  packs: Pack[];
  opened: number;
  allowed: number;
  perType: Record<string, number>;
  maxPerType: number | null;
  /** Master Pack rounds: how many Master Packs come first, and which packs (by id) the
   *  rares and mythics pulled from them unlocked, with the cards that did it. */
  master?: { count: number; unlocked: Record<string, string[]> };
}) {
  const [opened, setOpened] = useState(openedAtStart);
  const [perType, setPerType] = useState(perTypeAtStart);
  const [current, setCurrent] = useState<{ pack: Pack; request: string } | null>(null);
  const left = allowed - opened;
  const typeFull = (p: Pack) => !p.master && maxPerType != null && (perType[p.id!] ?? 0) >= maxPerType;
  const masterPack = master ? packs.find((p) => p.master) : undefined;
  const mastersDone = masterPack ? (perType[masterPack.id!] ?? 0) : 0;
  const mastersLeft = master ? master.count - mastersDone : 0;
  /** Why a pack can't be opened right now, or null if it can. */
  const blocked = (p: Pack): string | null => {
    if (typeFull(p)) return 'Limit reached';
    if (!master) return null;
    if (p.master) return mastersLeft > 0 ? null : 'Done for this round';
    if (mastersLeft > 0) return 'Open your Master Packs first';
    return master.unlocked[p.id!] ? null : 'Locked';
  };
  const shown = master ? [...packs].sort((a, b) => Number(!!b.master) - Number(!!a.master)) : packs;

  return (
    <>
      <section>
        <p>
          <strong>Round {round}.</strong> You’ve opened {opened} of {allowed} pack{allowed === 1 ? '' : 's'}.{' '}
          {left > 0 ? `${left} left to open.` : 'That’s all for this round.'}
          {maxPerType != null && ` At most ${maxPerType} of each pack per round.`}
        </p>
        {master && left > 0 && (
          <p>
            {mastersLeft > 0
              ? `Start with your Master Pack${master.count === 1 ? '' : 's'}: ${mastersLeft} left. Each rare or mythic you pull unlocks the packs that card is in.`
              : Object.keys(master.unlocked).length
                ? 'Your Master Pack rares and mythics unlocked the packs below. Open any mix of them.'
                : 'Your Master Packs didn’t unlock any packs.'}
          </p>
        )}
        {left <= 0 && (
          <p>
            See everything you pulled in your <Link href={`/leagues/${leagueId}/collection`}>collection</Link>.
          </p>
        )}
        {left > 0 && (
          <div className="grid">
            {shown.map((p) => {
              const why = blocked(p);
              const by = master?.unlocked[p.id!];
              return (
                <div key={p.id} className={why === 'Locked' ? 'packlink locked' : 'packlink'}>
                  <PackWrapper pack={p} />
                  <button disabled={!!why} onClick={() => setCurrent({ pack: p, request: crypto.randomUUID() })}>
                    {why ?? `Choose ${p.name}`}
                  </button>
                  <span className="muted">
                    {p.size} cards
                    {p.master && master ? ` · ${mastersDone} of ${master.count} opened` : ''}
                    {by && !p.master ? ` · unlocked by ${by.join(', ')}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
      {current && (
        <section>
          <h2>{current.pack.name}</h2>
          <Opener
            key={current.request}
            pack={current.pack}
            plain
            once
            label="Rip it open"
            roll={async () => {
              const r = await openPack(leagueId, current.pack.id!, current.request);
              return r.ok ? { cards: r.cards } : { error: r.error };
            }}
            onOpened={() => {
              setOpened((n) => n + 1);
              setPerType((m) => ({ ...m, [current.pack.id!]: (m[current.pack.id!] ?? 0) + 1 }));
            }}
          />
        </section>
      )}
    </>
  );
}
