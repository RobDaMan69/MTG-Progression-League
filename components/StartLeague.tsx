'use client';
import { ask } from '@/lib/ask';
import { useState } from 'react';
import { startLeague } from '@/app/leagues/actions';

/** The creator's Start button, greyed out while `waiting` lists what still has to happen first (shown by the page). */
export default function StartLeague({ leagueId, waiting }: { leagueId: string; waiting: string[] }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        className="big"
        disabled={busy || waiting.length > 0}
        onClick={async () => {
          if (!(await ask({ title: 'Start the league?', body: 'Settings, players and packs can’t be changed afterwards.', ok: 'Start' }))) return;
          setBusy(true);
          const r = await startLeague(leagueId);
          if (!r.ok) setMsg(r.error);
          setBusy(false);
        }}
      >
        Start league
      </button>
      {msg && (
        <span className="error" role="status">
          {msg}
        </span>
      )}
    </>
  );
}
