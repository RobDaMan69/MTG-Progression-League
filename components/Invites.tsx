'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addTestPlayer, answerInvite, cancelInvite, invitePlayer, searchPlayers } from '@/app/leagues/actions';
import Avatar from './Avatar';

type Player = { id: string; name: string; avatar: string | null; invited?: boolean };

/** The creator's search for registered players to invite, by name. */
export function InviteSearch({ leagueId }: { leagueId: string }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Player[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFound([]);
    if (q.trim().length < 2) return;
    const timer = setTimeout(async () => {
      const r = await searchPlayers(leagueId, q);
      if (r.ok) {
        setFound(r.players);
        setMsg(r.players.length ? '' : 'No players found with that name.');
      } else setMsg(r.error);
    }, 400);
    return () => clearTimeout(timer);
  }, [q, leagueId]);

  return (
    <div>
      <label>
        Invite someone who’s signed up{' '}
        <input type="search" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      </label>
      <ul className="plain">
        {found.map((p) => (
          <li key={p.id} className="person">
            <Avatar art={p.avatar} name={p.name} size={32} />
            <span style={{ flex: 1 }}>{p.name}</span>
            <button
              disabled={busy || p.invited}
              onClick={async () => {
                setBusy(true);
                const r = await invitePlayer(leagueId, p.id);
                if (r.ok) {
                  setFound((list) => list.map((x) => (x.id === p.id ? { ...x, invited: true } : x)));
                  setMsg(`Invited ${p.name}. They’ll see it on their home page.`);
                } else setMsg(r.error);
                setBusy(false);
              }}
            >
              {p.invited ? 'Invited' : 'Invite'}
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="muted">
        {msg}
      </p>
    </div>
  );
}

/** Take back a pending invite. */
export function CancelInvite({ leagueId, userId }: { leagueId: string; userId: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="link"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await cancelInvite(leagueId, userId);
        setBusy(false);
      }}
    >
      Cancel invite
    </button>
  );
}

/** Accept or decline an invite on the home page. */
export function AnswerInvite({ leagueId }: { leagueId: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const answer = async (accept: boolean) => {
    setBusy(true);
    const r = await answerInvite(leagueId, accept);
    if (r && !r.ok) {
      setMsg(r.error);
      setBusy(false);
    }
  };
  return (
    <>
      <button disabled={busy} onClick={() => answer(true)}>
        Join
      </button>{' '}
      <button className="link" disabled={busy} onClick={() => answer(false)}>
        Decline
      </button>{' '}
      <span className="error">{msg}</span>
    </>
  );
}

/** Adds a test bot, so the creator can try the league alone. */
export function AddTestPlayer({ leagueId }: { leagueId: string }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <p>
      <button
        className="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg('');
          const r = await addTestPlayer(leagueId);
          setBusy(false);
          if (!r.ok) setMsg(r.error);
          else router.refresh();
        }}
      >
        Add a test player
      </button>{' '}
      <span className="muted">
        Test bots let you try the league alone: they don’t open packs or build decks, and confirm whatever you report
        against them. Remove them before inviting real players if you like.
      </span>{' '}
      <span className="error" role="status">{msg}</span>
    </p>
  );
}
