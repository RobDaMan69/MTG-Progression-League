import { getLeague } from '@/lib/leagueData';
import { getMatches, getRoundKinds, type Match } from '@/lib/matches';
import { matchStatus, resultText } from '@/lib/matchText';
import { FixResult, MatchCard } from '@/components/MatchCard';
import { Winners } from '@/components/Standings';

export default async function MatchesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const leagueP = getLeague(id).then((l) => l!);
  // All at once, alongside the league.
  const [league, matches, kinds] = await Promise.all([leagueP, getMatches(id), getRoundKinds(id)]);
  if (league.inSetup) return <section>Matches start once the league has started and everyone has locked a deck.</section>;

  const names = new Map(league.players.map((p) => [p.id, p.name]));
  const nameRecord = Object.fromEntries(names);
  const avatars = Object.fromEntries(league.players.map((p) => [p.id, p.avatar]));
  const name = (u: string) => names.get(u) ?? 'Player';
  const bo3 = league.settings.matchFormat === 'bo3';
  const running = league.status === 'active';
  const current = league.round;
  const playingNow = running && current?.state === 'playing';

  const byRound = new Map<number, Match[]>();
  for (const m of matches) byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]);
  const roundTitle = (n: number) => (kinds.get(n) === 'playoff' ? `Round ${n} (playoff)` : `Round ${n}`);
  const mine = playingNow
    ? (byRound.get(current!.number) ?? []).filter((m) => m.playerA === league.me || m.playerB === league.me)
    : [];

  return (
    <>
      {league.status === 'complete' && <Winners winners={league.winners} name={name} />}

      {playingNow && (
        <section>
          <h2>
            Your matches<span className="side">{roundTitle(current!.number)}</span>
          </h2>
          {current!.kind === 'playoff' && <p className="shelf-note">Tied for the win: play each other with your latest deck.</p>}
          {mine.length ? (
            <ul className="vslist">
              {mine.map((m) => (
                <MatchCard key={m.id} leagueId={id} match={m} me={league.me} names={nameRecord} avatars={avatars} bo3={bo3} />
              ))}
            </ul>
          ) : (
            <p className="emptynote">No matches for you this round.</p>
          )}
          <p className="shelf-note">
            {bo3 ? 'Best of three. ' : ''}Report each result; your opponent confirms it.
          </p>
        </section>
      )}
      {running && current && current.state !== 'playing' && (
        <div className="banner">Round {current.number} pairings appear once everyone has locked a deck.</div>
      )}

      {[...byRound.keys()]
        .sort((a, b) => b - a)
        .map((n) => {
          const list = byRound.get(n)!;
          const open = list.filter((m) => matchStatus(m) !== 'confirmed' && matchStatus(m) !== 'bye').length;
          return (
            <details key={n} className="custom rounds" open={n === current?.number}>
              <summary>
                <span>{roundTitle(n)}</span>
                <span className="cs">{open ? `${open} to confirm` : 'All results in'}</span>
              </summary>
              <ul className="mlist">
                {list.map((m) => {
                  const status = matchStatus(m);
                  return (
                    <li key={m.id} className={status}>
                      <span className="who">
                        <b className={m.confirmed && m.winner === m.playerA ? 'w' : ''}>{name(m.playerA)}</b>
                        {m.playerB ? (
                          <>
                            <span className="muted"> vs </span>
                            <b className={m.confirmed && m.winner === m.playerB ? 'w' : ''}>{name(m.playerB)}</b>
                          </>
                        ) : (
                          <span className="muted"> · bye</span>
                        )}
                      </span>
                      <span className="res">
                        {status === 'unreported' ? (
                          <span className="muted">Not reported</span>
                        ) : status === 'reported' ? (
                          <span className="muted">{resultText(m, name, bo3)} · unconfirmed</span>
                        ) : (
                          resultText(m, name, bo3)
                        )}
                      </span>
                      {league.isCreator && running && (
                        <span className="fix">
                          <FixResult leagueId={id} match={m} names={nameRecord} bo3={bo3} />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
    </>
  );
}
