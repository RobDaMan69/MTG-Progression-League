'use client';
import { useState } from 'react';
import { lockDecks, startBuilding } from '@/app/leagues/actions';

/** Creator buttons that move the round along. */
export default function RoundControls({
  leagueId,
  state,
  notOpened,
  noDeck,
}: {
  leagueId: string;
  state: string;
  notOpened: string[];
  noDeck: string[];
}) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>, question: string) => {
    if (!confirm(question)) return;
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (!r.ok) setMsg(r.error ?? 'Something went wrong.');
  };

  if (state === 'opening')
    return (
      <p>
        Deck building starts by itself once everyone has opened their packs.{' '}
        <button
          disabled={busy}
          onClick={() =>
            run(
              () => startBuilding(leagueId),
              notOpened.length
                ? `${notOpened.join(', ')} still ha${notOpened.length === 1 ? 's' : 've'} unopened packs, which they’ll lose. Start deck building anyway?`
                : 'Start deck building now?',
            )
          }
        >
          Start deck building now
        </button>{' '}
        <span className="error">{msg}</span>
      </p>
    );

  if (state === 'building')
    return (
      <p>
        {noDeck.length ? `Waiting for decks from ${noDeck.join(', ')}.` : 'Everyone has saved a deck.'}{' '}
        <button
          disabled={busy || noDeck.length > 0}
          onClick={() => run(() => lockDecks(leagueId), 'Lock all decks for this round? Nobody can change their deck after this.')}
        >
          Lock decks
        </button>{' '}
        <span className="error">{msg}</span>
      </p>
    );

  return null;
}
