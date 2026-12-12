import type { Standing } from '@/lib/matches';
import Avatar from './Avatar';

type Player = { id: string; name: string; avatar: string | null; bot?: boolean };

/**
 * The leaderboard: rank, picture, name with a bar towards the win target, and
 * the record. Wins count confirmed results only; playoffs aren't included.
 */
export default function Standings({
  rows,
  players,
  me,
  winsToWin,
  winners,
  status,
}: {
  rows: Standing[];
  players: Player[];
  me: string;
  winsToWin: number;
  winners: string[];
  /** A short line per player under their name, such as this round's progress. */
  status?: Map<string, React.ReactNode>;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <ol className="board">
      {rows.map((r, i) => {
        const p = byId.get(r.userId);
        const name = p?.name ?? 'Player';
        const extra = [r.draws ? `${r.draws}D` : '', r.byes ? `${r.byes} bye${r.byes === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
        return (
          <li key={r.userId} className={r.userId === me ? 'me' : ''}>
            <span className="rank">{i + 1}</span>
            <Avatar art={p?.avatar} name={name} size={40} />
            <span className="who">
              <span className="nm">
                {winners.includes(r.userId) && <span className="trophy">🏆 </span>}
                {name}
                {p?.bot && <span className="tagchip">Bot</span>}
              </span>

              <span className="bar" title={r.wins >= winsToWin ? 'Reached the target' : `${winsToWin - r.wins} more to win`}>
                <i style={{ width: `${Math.min(100, (r.wins / winsToWin) * 100)}%` }} />
              </span>
            </span>
            <span className="st">{status?.get(r.userId)}</span>
            <span className="rec">
              {extra && <small>{extra}</small>}
              {r.wins}
              <span className="ls">–{r.losses}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function Winners({ winners, name }: { winners: string[]; name: (id: string) => string }) {
  return (
    <section className="lhero">
      <span className="kicker">League complete</span>
      <div className="big">
        🏆 {winners.length ? winners.map(name).join(' & ') : 'Nobody'} {winners.length > 1 ? 'share the win' : 'wins'}
      </div>
    </section>
  );
}
