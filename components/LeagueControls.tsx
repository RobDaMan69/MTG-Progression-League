'use client';
import { useState } from 'react';
import { deleteLeague, newInviteCode, removePlayer } from '@/app/leagues/actions';

export function PlayerButton({ leagueId, userId, label }: { leagueId: string; userId: string; label: string }) {
  const [err, setErr] = useState('');
  return (
    <>
      <button
        className="link"
        onClick={async () => {
          if (!confirm(label === 'Leave league' ? 'Leave this league?' : 'Remove this player from the league?')) return;
          const r = await removePlayer(leagueId, userId);
          if (r && !r.ok) setErr(r.error);
        }}
      >
        {label}
      </button>{' '}
      <span className="error">{err}</span>
    </>
  );
}

export function InviteBox({ leagueId, code, link, canRenew }: { leagueId: string; code: string; link: string; canRenew: boolean }) {
  const [msg, setMsg] = useState('');
  return (
    <>
      <h3>Invite players</h3>
      <p>
        Send your friends this link: <a href={link}>{link}</a>{' '}
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setMsg('Link copied.');
          }}
        >
          Copy link
        </button>
      </p>
      <p>
        Or they can enter the code <code className="invite">{code}</code> on the home page.
      </p>
      {canRenew && (
        <p>
          <button
            className="link"
            onClick={async () => {
              if (!confirm('Make a new code? The old link and code will stop working.')) return;
              const r = await newInviteCode(leagueId);
              setMsg(r.ok ? 'New code made.' : r.error);
            }}
          >
            Make a new code
          </button>
        </p>
      )}
      <p role="status">{msg}</p>
    </>
  );
}

export function LeagueActions({ leagueId, isCreator, me }: { leagueId: string; isCreator: boolean; me: string }) {
  const [err, setErr] = useState('');
  return (
    <section>
      {isCreator ? (
        <button
          className="danger"
          onClick={async () => {
            if (!confirm('Delete this league, its settings and its packs for everyone? This can’t be undone.')) return;
            const r = await deleteLeague(leagueId);
            if (r && !r.ok) setErr(r.error);
          }}
        >
          Delete league
        </button>
      ) : (
        <PlayerButton leagueId={leagueId} userId={me} label="Leave league" />
      )}{' '}
      <span className="error">{err}</span>
    </section>
  );
}
