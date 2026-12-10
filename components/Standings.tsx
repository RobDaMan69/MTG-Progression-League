import type { Standing } from '@/lib/matches';

/** The standings table. Wins count confirmed results only; playoffs aren't included. */
export default function Standings({
  rows,
  names,
  me,
  winsToWin,
  winners,
}: {
  rows: Standing[];
  names: Map<string, string>;
  me: string;
  winsToWin: number;
  winners: string[];
}) {
  const anyByes = rows.some((r) => r.byes > 0);
  const anyDraws = rows.some((r) => r.draws > 0);
  return (
    <table>
      <thead>
        <tr>
          <th style={{ textAlign: 'left' }}>Player</th>
          <th>Wins</th>
          <th>Losses</th>
          {anyDraws && <th>Draws</th>}
          {anyByes && <th>Byes</th>}
          <th style={{ textAlign: 'left' }}>To go</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.userId}>
            <td>
              {winners.includes(r.userId) ? '🏆 ' : ''}
              {r.userId === me ? <strong>{names.get(r.userId) ?? 'Player'}</strong> : (names.get(r.userId) ?? 'Player')}
            </td>
            <td style={{ textAlign: 'center' }}>{r.wins}</td>
            <td style={{ textAlign: 'center' }}>{r.losses}</td>
            {anyDraws && <td style={{ textAlign: 'center' }}>{r.draws}</td>}
            {anyByes && <td style={{ textAlign: 'center' }}>{r.byes}</td>}
            <td className="muted">{r.wins >= winsToWin ? 'reached the target' : `${winsToWin - r.wins} more`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Winners({ winners, name }: { winners: string[]; name: (id: string) => string }) {
  return (
    <section>
      <h2>🏆 {winners.length > 1 ? 'Shared win' : 'League winner'}</h2>
      <p>
        {winners.length ? winners.map(name).join(' and ') : 'Nobody'} {winners.length > 1 ? 'share' : 'wins'} the league.
      </p>
    </section>
  );
}
