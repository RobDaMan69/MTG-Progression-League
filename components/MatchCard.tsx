'use client';
import { useId, useState } from 'react';
import { confirmResult, reportResult, setResult } from '@/app/leagues/actions';
import { matchStatus, resultText, type MatchLike } from '@/lib/matchText';

type M = MatchLike & { id: string };

/** One of your matches this round: report it, or confirm what your opponent reported. */
export function MatchCard({
  leagueId,
  match,
  me,
  names,
  bo3,
}: {
  leagueId: string;
  match: M;
  me: string;
  names: Record<string, string>;
  bo3: boolean;
}) {
  const name = (id: string) => names[id] ?? 'Player';
  const them = match.playerA === me ? match.playerB : match.playerA;
  const status = matchStatus(match);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(f: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    setMsg('');
    const r = await f();
    if (!r.ok) setMsg(r.error ?? 'Something went wrong.');
    else setEditing(false);
    setBusy(false);
  }

  if (!them) {
    return (
      <li>
        <strong>Bye</strong> <span className="muted">· {match.winner ? 'counts as a win' : 'no game for you in this slot'}</span>
      </li>
    );
  }

  const fromMe = (id: string | null) => (id === me ? 'You' : id ? name(id) : '');
  const result = resultText(match, (id) => (id === me ? 'You' : name(id)), bo3);

  return (
    <li>
      <strong>vs {name(them)}</strong>{' '}
      {status === 'confirmed' && <span className="ok">· {result}</span>}
      {status === 'reported' && (
        <span className="muted">
          · {fromMe(match.reportedBy)} reported: {result}
        </span>
      )}
      {status === 'unreported' && <span className="muted">· not reported yet</span>}
      <div>
        {status === 'reported' && match.reportedBy !== me && !editing && (
          <>
            <button disabled={busy} onClick={() => run(() => confirmResult(leagueId, match.id))}>
              Confirm
            </button>{' '}
            <button className="link" disabled={busy} onClick={() => setEditing(true)}>
              That’s not right
            </button>
          </>
        )}
        {status === 'reported' && match.reportedBy === me && !editing && (
          <>
            <span className="muted">Waiting for {name(them)} to confirm. </span>
            <button className="link" disabled={busy} onClick={() => setEditing(true)}>
              Change my report
            </button>
          </>
        )}
        {(status === 'unreported' || editing) && (
          <ReportForm
            bo3={bo3}
            busy={busy}
            opponent={name(them)}
            onCancel={editing ? () => setEditing(false) : undefined}
            onSubmit={(outcome, mine, theirs) => run(() => reportResult(leagueId, match.id, outcome, mine, theirs))}
          />
        )}
        <span className="error" role="status">
          {msg}
        </span>
      </div>
    </li>
  );
}

function ReportForm({
  bo3,
  busy,
  opponent,
  onSubmit,
  onCancel,
}: {
  bo3: boolean;
  busy: boolean;
  opponent: string;
  onSubmit: (outcome: 'win' | 'loss' | 'draw', mine: number | null, theirs: number | null) => void;
  onCancel?: () => void;
}) {
  const group = useId();
  const [outcome, setOutcome] = useState<'win' | 'loss' | 'draw' | ''>('');
  const [mine, setMine] = useState(0);
  const [theirs, setTheirs] = useState(0);
  const pick = (o: 'win' | 'loss' | 'draw') => {
    setOutcome(o);
    if (o === 'win') (setMine(2), setTheirs(0));
    if (o === 'loss') (setMine(0), setTheirs(2));
    if (o === 'draw') (setMine(1), setTheirs(1));
  };
  const games = [0, 1, 2];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (outcome) onSubmit(outcome, bo3 ? mine : null, bo3 ? theirs : null);
      }}
    >
      {(['win', 'loss', 'draw'] as const).map((o) => (
        <label key={o} style={{ marginRight: '.8em' }}>
          <input type="radio" name={group} checked={outcome === o} onChange={() => pick(o)} />{' '}
          {o === 'win' ? 'I won' : o === 'loss' ? 'I lost' : 'Draw'}
        </label>
      ))}
      {bo3 && outcome && (
        <span style={{ marginRight: '.8em' }}>
          Games: me{' '}
          <select value={mine} onChange={(e) => setMine(+e.target.value)} aria-label="Games I won">
            {games.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>{' '}
          – {opponent}{' '}
          <select value={theirs} onChange={(e) => setTheirs(+e.target.value)} aria-label={`Games ${opponent} won`}>
            {games.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </span>
      )}
      <button disabled={busy || !outcome}>Report</button>{' '}
      {onCancel && (
        <button type="button" className="link" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}

/** The creator's control to set or fix any result. */
export function FixResult({
  leagueId,
  match,
  names,
  bo3,
}: {
  leagueId: string;
  match: M;
  names: Record<string, string>;
  bo3: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [winner, setWinner] = useState<string>(match.confirmed || match.reportedBy ? (match.winner ?? '') : match.playerA);
  const [a, setA] = useState(match.gamesA ?? 2);
  const [b, setB] = useState(match.gamesB ?? 0);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const name = (id: string) => names[id] ?? 'Player';
  if (!open)
    return (
      <button className="link" onClick={() => setOpen(true)}>
        {match.confirmed ? 'Fix result' : 'Set result'}
      </button>
    );
  const bye = !match.playerB;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg('');
        const useGames = bo3 && !bye;
        const r = await setResult(leagueId, match.id, winner || null, useGames ? a : null, useGames ? b : null);
        if (!r.ok) setMsg(r.error);
        else setOpen(false);
        setBusy(false);
      }}
    >
      <select value={winner} onChange={(e) => setWinner(e.target.value)} aria-label="Result">
        <option value={match.playerA}>{name(match.playerA)} {bye ? 'gets a win' : 'won'}</option>
        {match.playerB && <option value={match.playerB}>{name(match.playerB)} won</option>}
        <option value="">{bye ? 'Bye, no win' : 'Draw'}</option>
      </select>{' '}
      {bo3 && !bye && (
        <>
          Games {name(match.playerA)}{' '}
          <select value={a} onChange={(e) => setA(+e.target.value)} aria-label={`Games ${name(match.playerA)} won`}>
            {[0, 1, 2, 3].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>{' '}
          – {name(match.playerB!)}{' '}
          <select value={b} onChange={(e) => setB(+e.target.value)} aria-label={`Games ${name(match.playerB!)} won`}>
            {[0, 1, 2, 3].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>{' '}
        </>
      )}
      <button disabled={busy}>Save</button>{' '}
      <button type="button" className="link" onClick={() => setOpen(false)}>
        Cancel
      </button>{' '}
      <span className="error" role="status">
        {msg}
      </span>
    </form>
  );
}
