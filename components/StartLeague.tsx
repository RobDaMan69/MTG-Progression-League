'use client';
import { useState } from 'react';
import { startLeague } from '@/app/leagues/actions';

/** The creator's Start button. `waiting` is what still has to happen first. */
export default function StartLeague({ leagueId, waiting }: { leagueId: string; waiting: string[] }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="startbar">
      <button
        disabled={busy || waiting.length > 0}
        onClick={async () => {
          if (!confirm('Start the league now? Settings, players and packs can’t be changed afterwards.')) return;
          setBusy(true);
          const r = await startLeague(leagueId);
          if (!r.ok) setMsg(r.error);
          setBusy(false);
        }}
      >
        Start league
      </button>
      {waiting.length > 0 && <span className="muted">{waiting.join(' ')}</span>}
      <span className="error" role="status">
        {msg}
      </span>
    </div>
  );
}
