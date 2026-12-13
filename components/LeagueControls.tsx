'use client';
import { ask } from '@/lib/ask';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addTestPlayer, deleteLeague, newInviteCode, removePlayer } from '@/app/leagues/actions';
import { InviteSearch } from './Invites';

export function PlayerButton({ leagueId, userId, label }: { leagueId: string; userId: string; label: string }) {
  const [err, setErr] = useState('');
  return (
    <>
      <button
        className="link"
        onClick={async () => {
          if (!(await ask(label === 'Leave league' ? { title: 'Leave this league?', ok: 'Leave', danger: true } : { title: 'Remove this player?', body: 'They leave the league.', ok: 'Remove', danger: true }))) return;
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

/**
 * Getting people into the lobby, in one line: the code, Copy link and Share.
 * The host also gets invite-by-name (opens a search under the line), a test
 * bot and a new code.
 */
export function InviteStrip({
  leagueId,
  leagueName,
  code,
  link,
  host,
}: {
  leagueId: string;
  leagueName: string;
  code: string;
  link: string;
  host: boolean;
}) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const router = useRouter();
  const text = `Join my Magic progression league “${leagueName}”: ${link}`;
  const copy = async (what: string, done: string) => {
    try {
      await navigator.clipboard.writeText(what);
      setMsg(done);
    } catch {
      setMsg(`Couldn’t copy. The link is ${link}`);
    }
  };
  return (
    <div className="invitestrip">
      <div className="ivline">
        <span className="ivcode" title="Invite code: enter it on the Leagues page">
          <span className="kicker">Code</span>
          <span className="code" aria-label="Invite code">
            {code}
          </span>
        </span>
        <button className="small" onClick={() => copy(link, 'Link copied.')}>
          Copy link
        </button>
        {/* Always shown (so nothing moves once the page loads); copies the message where sharing isn't available. */}
        <button
          className="ghost small"
          onClick={() =>
            'share' in navigator
              ? navigator.share({ title: leagueName, text: `Join my Magic progression league “${leagueName}”`, url: link }).catch(() => {})
              : copy(text, 'Message copied. Paste it into Discord or a text.')
          }
        >
          Share
        </button>
        {host && (
          <span className="ivmore">
            <button className="ghost small" aria-expanded={searching} onClick={() => setSearching((x) => !x)}>
              By name
            </button>
            <button
              className="ghost small"
              disabled={busy}
              title="Bots skip packs and decks and accept any result, so you can try the league alone."
              onClick={async () => {
                setBusy(true);
                setMsg('');
                const r = await addTestPlayer(leagueId);
                setBusy(false);
                if (!r.ok) setMsg(r.error);
                else router.refresh();
              }}
            >
              Add bot
            </button>
            <button
              className="link"
              onClick={async () => {
                if (!(await ask({ title: 'Make a new code?', body: 'The old link and code stop working.', ok: 'New code' }))) return;
                const r = await newInviteCode(leagueId);
                setMsg(r.ok ? 'New code made.' : r.error);
              }}
            >
              New code
            </button>
          </span>
        )}
      </div>
      {searching && <InviteSearch leagueId={leagueId} />}
      {msg && (
        <p role="status" className="muted ivmsg">
          {msg}
        </p>
      )}
    </div>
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
    <div className="dangerrow">
      <span className="error">{err}</span>
      {isCreator ? (
        <button
          className="danger small"
          onClick={async () => {
            const yes = await ask({
              title: `Delete “${name}”?`,
              body: started
                ? 'It’s deleted for every player, with all its rounds, pulls, decks and results. This can’t be undone.'
                : 'It’s deleted for everyone. This can’t be undone.',
              ok: 'Delete league',
              danger: true,
              typeToConfirm: started ? name : undefined,
            });
            if (!yes) return;
            const r = await deleteLeague(leagueId);
            if (r && !r.ok) setErr(r.error);
          }}
        >
          Delete league
        </button>
      ) : (
        <PlayerButton leagueId={leagueId} userId={me} label="Leave league" />
      )}
    </div>
  );
}
