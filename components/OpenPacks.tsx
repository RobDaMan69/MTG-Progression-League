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
}: {
  leagueId: string;
  round: number;
  packs: Pack[];
  opened: number;
  allowed: number;
  perType: Record<string, number>;
  maxPerType: number | null;
}) {
  const [opened, setOpened] = useState(openedAtStart);
  const [perType, setPerType] = useState(perTypeAtStart);
  const [current, setCurrent] = useState<{ pack: Pack; request: string } | null>(null);
  const left = allowed - opened;
  const typeFull = (p: Pack) => maxPerType != null && (perType[p.id!] ?? 0) >= maxPerType;

  return (
    <>
      <section>
        <p>
          <strong>Round {round}.</strong> You’ve opened {opened} of {allowed} pack{allowed === 1 ? '' : 's'}.{' '}
          {left > 0 ? `${left} left to open.` : 'That’s all for this round.'}
          {maxPerType != null && ` At most ${maxPerType} of each pack per round.`}
        </p>
        {left <= 0 && (
          <p>
            See everything you pulled in your <Link href={`/leagues/${leagueId}/collection`}>collection</Link>.
          </p>
        )}
        {left > 0 && (
          <div className="grid">
            {packs.map((p) => (
              <div key={p.id} className="packlink">
                <PackWrapper pack={p} />
                <button
                  disabled={typeFull(p)}
                  onClick={() => setCurrent({ pack: p, request: crypto.randomUUID() })}
                >
                  {typeFull(p) ? 'Limit reached' : `Choose ${p.name}`}
                </button>
                <span className="muted">{p.size} cards</span>
              </div>
            ))}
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
