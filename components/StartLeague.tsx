'use client';
import { useState } from 'react';
import { startLeague } from '@/app/leagues/actions';

export default function StartLeague({ leagueId, problems }: { leagueId: string; problems: string[] }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <section>
      <h2>Start the league</h2>
      {problems.length ? (
        <ul>
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        <p>Everything’s ready. Starting locks the settings, the player list and the packs, and opens round 1.</p>
      )}
      <button
        disabled={busy || problems.length > 0}
        onClick={async () => {
          if (!confirm('Start the league now? Settings, players and packs can’t be changed afterwards.')) return;
          setBusy(true);
          const r = await startLeague(leagueId);
          if (!r.ok) setMsg(r.error);
          setBusy(false);
        }}
      >
        Start league
      </button>{' '}
      <span className="error" role="status">
        {msg}
      </span>
    </section>
  );
}
