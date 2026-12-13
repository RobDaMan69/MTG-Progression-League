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
      <section>
        <h2>
          Record<span className="side">Bots not counted</span>
        </h2>
        <div className="stats record4">
          <div className="stat">
            <span className="k">Wins</span>
            <span className="v">{total.wins}</span>
          </div>
          <div className="stat">
            <span className="k">Losses</span>
            <span className="v">{total.losses}</span>
          </div>
          <div className="stat">
            <span className="k">Draws</span>
            <span className="v">{total.draws}</span>
          </div>
          <div className="stat">
            <span className="k">Win rate</span>
            <span className="v">{pct(total.wins, total.losses, total.draws)}%</span>
          </div>
        </div>
      </section>

      <div className="ovgrid">
        <section>
          <h2>
            Rivals<span className="side">{opponents.length}</span>
          </h2>
          {opponents.length ? (
            <ul className="roster rivals">
              {opponents.map((o) => {
                const games = o.wins + o.losses + o.draws;
                return (
                  <li key={o.id}>
                    <Avatar art={o.avatar} name={o.name} size={38} />
                    <span className="who">
                      <span className="nm">
                        {o.name}
                        {o.bot && <span className="tagchip">Bot</span>}
                      </span>
                      <span className="split" aria-label={`${pct(o.wins, o.losses, o.draws)}% wins`}>
                        <i className="w" style={{ flexGrow: o.wins }} />
                        <i className="d" style={{ flexGrow: o.draws }} />
                        <i className="l" style={{ flexGrow: o.losses || (games ? 0 : 1) }} />
                      </span>
                    </span>
                    <span className="rec">
                      {o.wins}
                      <span className="ls">–{o.losses}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="emptynote">No confirmed matches yet.</p>
          )}
        </section>

        <section>
          <h2>
            Matches<span className="side">{matches.length}</span>
          </h2>
          {matches.length ? (
            <ul className="mlist hist">
              {matches.map((m) => (
                <li key={m.id}>
                  <span className={'tagchip ' + (m.outcome === 'win' ? 'ok' : m.outcome === 'loss' ? 'bad' : '')}>{WORD[m.outcome]}</span>
                  <span className="who">
                    <b>{name(m.opponent)}</b>
                    {m.score && <span className="muted"> {m.score[0]}–{m.score[1]}</span>}
                  </span>
                  <Link className="res" href={`/leagues/${m.league}`}>
                    {m.leagueName} · R{m.round}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="emptynote">Matches show here once results are confirmed.</p>
          )}
        </section>
      </div>

      <section>
        <h2>
          Decks<span className="side">{decks.length}</span>
        </h2>
        {decks.length ? (
          <div className="decks">
            {decks.map((d) => {
              const size = d.cards.reduce((n, c) => n + c.qty, 0);
              return (
                <details key={`${d.league}-${d.round}`}>
                  <summary>
                    <b>{d.leagueName}</b>
                    <span className="muted">
                      Round {d.round} · {size} card{size === 1 ? '' : 's'}{d.locked ? '' : ' · not locked'}
                    </span>
                  </summary>
                  <pre className="decklist">{deckText(Object.fromEntries(d.cards.map((c) => [c.name, c.qty])))}</pre>
                </details>
              );
            })}
          </div>
        ) : (
          <p className="emptynote">Decks you save in a league show here.</p>
        )}
      </section>
    </>
  );
}
