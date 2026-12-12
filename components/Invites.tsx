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
    <div className="searchrow">
      <h3>By name</h3>
      <input type="search" aria-label="Find a player by name" placeholder="Search players…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      <ul className="roster">
        {found.map((p) => (
          <li key={p.id}>
            <Avatar art={p.avatar} name={p.name} size={32} />
            <span className="who">
              <span className="nm">{p.name}</span>
            </span>
            <button
              className="small"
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
      {msg && (
        <p role="status" className="muted">
          {msg}
        </p>
      )}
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
    <p className="botrow">
      <button
        className="ghost small"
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
        Add a test bot
      </button>{' '}
      <span className="muted">Try the league alone: bots skip packs and decks, and accept any result.</span>{' '}
      <span className="error" role="status">{msg}</span>
    </p>
  );
}
