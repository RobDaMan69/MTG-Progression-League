'use client';
import { useState } from 'react';
import { lockDecks } from '@/app/leagues/actions';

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

  if (state === 'opening' || state === 'building')
    return (
      <p>
        {noDeck.length ? `Waiting for decks from ${noDeck.join(', ')}.` : 'Everyone has saved a deck.'}{' '}
        <button
          disabled={busy || noDeck.length > 0}
          onClick={() =>
            run(
              () => lockDecks(leagueId),
              (notOpened.length
                ? `${notOpened.join(', ')} still ha${notOpened.length === 1 ? 's' : 've'} unopened packs, which will be lost. `
                : '') + 'Lock all decks for this round? Nobody can change their deck or open packs after this.',
            )
          }
        >
          Lock decks
        </button>{' '}
        <span className="error">{msg}</span>
      </p>
    );

  return null;
}
