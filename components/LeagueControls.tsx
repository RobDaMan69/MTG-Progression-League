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

export function InviteBox({
  leagueId,
  leagueName,
  code,
  link,
  canRenew,
}: {
  leagueId: string;
  leagueName: string;
  code: string;
  link: string;
  canRenew: boolean;
}) {
  const [msg, setMsg] = useState('');
  const text = `Join my Magic progression league “${leagueName}”: ${link}`;
  const copy = async (what: string, done: string) => {
    try {
      await navigator.clipboard.writeText(what);
      setMsg(done);
    } catch {
      setMsg('Couldn’t copy. Select the link and copy it yourself.');
    }
  };
  return (
    <>
      <h3>Invite players</h3>
      <p>
        Send your friends this link: <a href={link}>{link}</a>
      </p>
      <p>
        <button onClick={() => copy(link, 'Link copied.')}>Copy link</button>{' '}
        <button onClick={() => copy(text, 'Message copied. Paste it into Discord or a text.')}>Copy invite message</button>{' '}
        {/* Always shown (so nothing moves once the page loads); copies the message where sharing isn't available. */}
        <button
          onClick={() =>
            'share' in navigator
              ? navigator.share({ title: leagueName, text: `Join my Magic progression league “${leagueName}”`, url: link }).catch(() => {})
              : copy(text, 'Message copied. Paste it into Discord or a text.')
          }
        >
          Share…
        </button>
      </p>
      <p className="muted">
        They can open the link before signing in. Or they can enter the code <code className="invite">{code}</code> on the
        home page.
      </p>
      {canRenew && (
        <p>
          <button
            className="link"
            onClick={async () => {
              if (!confirm('Make a new code? The old link and code will stop working.')) return;
              const r = await newInviteCode(leagueId);
              setMsg(r.ok ? 'New code made. Send the new link.' : r.error);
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

export function LeagueActions({
  leagueId,
  isCreator,
  me,
  name,
  started,
}: {
  leagueId: string;
  isCreator: boolean;
  me: string;
  name: string;
  started: boolean;
}) {
  const [err, setErr] = useState('');
  return (
    <section>
      {isCreator ? (
        <button
          className="danger"
          onClick={async () => {
            if (started) {
              const typed = prompt(
                `Delete “${name}” for every player? All its rounds, pulls, decks and results go too. This can’t be undone.\n\nType the league’s name to confirm:`,
              );
              if (typed === null) return;
              if (typed.trim() !== name.trim()) return setErr('The name didn’t match, so nothing was deleted.');
            } else if (!confirm(`Delete “${name}” for everyone? This can’t be undone.`)) return;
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
