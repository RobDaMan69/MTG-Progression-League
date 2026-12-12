import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import { myId } from '@/lib/supabase/server';
import { getDeckHistory, getMatchHistory } from '@/lib/history';
import Avatar from '@/components/Avatar';
import { deckText } from '@/lib/deck';
import ScreenHead from '@/components/ScreenHead';

export const metadata = { title: 'History · Progression League' };

const pct = (w: number, l: number, d: number) => (w + l + d ? Math.round((w / (w + l + d)) * 100) : 0);
const WORD = { win: 'Won', loss: 'Lost', draw: 'Drew' } as const;

export default async function HistoryPage() {
  const me = (await myId()) ?? '';
  const [user, { matches, opponents, total, name }, decks] = await Promise.all([
    requireProfile('/history'),
    getMatchHistory(me),
    getDeckHistory(me),
  ]);
  if (!user) redirect('/login?next=/history');

  return (
    <>
      <ScreenHead kicker="Your record" title="History" />
      <section className="record">
        <div>
          <span className="num">{total.wins}</span>
          <span>Wins</span>
        </div>
        <div>
          <span className="num">{total.losses}</span>
          <span>Losses</span>
        </div>
        <div>
          <span className="num">{total.draws}</span>
          <span>Draws</span>
        </div>
        <div>
          <span className="num">{pct(total.wins, total.losses, total.draws)}%</span>
          <span>Win rate</span>
        </div>
        <div>
          <span className="num">{decks.length}</span>
          <span>Decks</span>
        </div>
        <p className="muted" style={{ flexBasis: '100%', margin: 0 }}>Games against test bots aren’t counted here.</p>
      </section>

      <section>
        <h2>Against everyone you’ve played</h2>
        {opponents.length ? (
          <table className="h2h">
            <thead>
              <tr>
                <th>Opponent</th>
                <th>W</th>
                <th>L</th>
                <th>D</th>
                <th>Win rate</th>
              </tr>
            </thead>
            <tbody>
              {opponents.map((o) => (
                <tr key={o.id}>
                  <td className="person">
                    <Avatar art={o.avatar} name={o.name} size={32} /> {o.name}
                    {o.bot && <span className="chip bot">test bot</span>}
                  </td>
                  <td>{o.wins}</td>
                  <td>{o.losses}</td>
                  <td>{o.draws}</td>
                  <td>
                    <span className="wl">
                      <span style={{ width: `${pct(o.wins, o.losses, o.draws)}%` }} />
                    </span>{' '}
                    {pct(o.wins, o.losses, o.draws)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No confirmed matches yet.</p>
        )}
      </section>

      <section>
        <h2>Matches ({matches.length})</h2>
        {matches.length ? (
          <ul className="plain">
            {matches.map((m) => (
              <li key={m.id}>
                <span className={'result ' + m.outcome}>{WORD[m.outcome]}</span> against <strong>{name(m.opponent)}</strong>
                {m.score && ` ${m.score[0]}–${m.score[1]}`}{' '}
                <span className="muted">
                  · <Link href={`/leagues/${m.league}`}>{m.leagueName}</Link>, round {m.round}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Matches show here once results are confirmed.</p>
        )}
      </section>

      <section>
        <h2>Your decks</h2>
        {decks.length ? (
          decks.map((d) => {
            const size = d.cards.reduce((n, c) => n + c.qty, 0);
            return (
              <details key={`${d.league}-${d.round}`}>
                <summary>
                  <strong>{d.leagueName}</strong>, round {d.round} · {size} cards{d.locked ? ' · locked' : ' · not locked'}
                </summary>
                <pre className="decklist">{deckText(Object.fromEntries(d.cards.map((c) => [c.name, c.qty])))}</pre>
              </details>
            );
          })
        ) : (
          <p className="muted">Decks you save in a league show here.</p>
        )}
      </section>
    </>
  );
}
