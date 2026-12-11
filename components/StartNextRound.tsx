'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { startNextRound } from '@/app/leagues/actions';

/** The creator's button once every match of a round is in. */
export default function StartNextRound({ leagueId, next }: { leagueId: string; next: number }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <div className="startbar">
      <button
        className="big"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg('');
          const r = await startNextRound(leagueId);
          setBusy(false);
          if (!r.ok) setMsg(r.error);
          else router.refresh();
        }}
      >
        Start round {next}
      </button>
      <span className="muted">Every result is in. Rewards for this round are handed out when the next one starts.</span>
      <span className="error" role="status">
        {msg}
      </span>
    </div>
  );
}
