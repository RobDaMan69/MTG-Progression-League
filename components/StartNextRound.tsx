'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { startNextRound } from '@/app/leagues/actions';

/**
 * The creator's round button, at the end of the league's tab bar. Greyed out
 * ("Round N in progress") until every result is in, then it glows: "Start
 * round N+1". Rewards for the finished round are handed out when it's pressed.
 */
export default function StartNextRound({ leagueId, round, ready }: { leagueId: string; round: number; ready: boolean }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <div className="roundgo">
      <span className={'glow' + (ready ? ' ready' : '')}>
        <button
          disabled={!ready || busy}
          title={ready ? 'Every result is in. Rewards for this round are handed out when the next one starts.' : 'Every match of this round has to be reported first.'}
          onClick={async () => {
            setBusy(true);
            setMsg('');
            const r = await startNextRound(leagueId);
            setBusy(false);
            if (!r.ok) setMsg(r.error);
            else router.refresh();
          }}
        >
          {ready ? `Start round ${round + 1}` : `Round ${round} in progress`}
        </button>
      </span>
      {msg && (
        <span className="error" role="status">
          {msg}
        </span>
      )}
    </div>
  );
}
