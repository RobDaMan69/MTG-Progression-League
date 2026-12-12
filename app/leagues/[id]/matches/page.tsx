import { getLeague } from '@/lib/leagueData';
import { getMatches, getRoundKinds, getStandings, type Match } from '@/lib/matches';
import { matchStatus, resultText } from '@/lib/matchText';
import { FixResult, MatchCard } from '@/components/MatchCard';
import Standings, { Winners } from '@/components/Standings';

export default async function MatchesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const leagueP = getLeague(id).then((l) => l!);
  // All at once, alongside the league.
  const [league, matches, standings, kinds] = await Promise.all([
    leagueP,
    getMatches(id),
    getStandings(id, leagueP.then((l) => new Map((l?.players ?? []).map((p) => [p.id, p.name])))),
    getRoundKinds(id),
  ]);
  if (league.inSetup) return <section>Matches start once the league has started and everyone has locked a deck.</section>;

  const names = new Map(league.players.map((p) => [p.id, p.name]));
  const nameRecord = Object.fromEntries(names);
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
          <h2>Your matches: {roundTitle(current!.number)}</h2>
          {current!.kind === 'playoff' && (
            <p className="muted">Tied for the win: the tied players play each other. Use your latest locked deck.</p>
          )}
          {mine.length ? (
            <ul className="plain">
              {mine.map((m) => (
                <MatchCard key={m.id} leagueId={id} match={m} me={league.me} names={nameRecord} bo3={bo3} />
              ))}
            </ul>
          ) : (
            <p>You have no matches this round.</p>
          )}
          <p className="muted">
            {bo3 ? 'Best of three.' : 'One game per match.'} One player reports the result and the other confirms it. If you
            disagree, report what happened and your opponent confirms that instead. The league creator can fix any result.
          </p>
        </section>
      )}
      {running && current && current.state !== 'playing' && (
        <section>
          <p>
            Round {current.number} pairings appear here once everyone has locked their deck.
          </p>
        </section>
      )}

      <section>
        <h2>Standings</h2>
        <p className="muted">First to {league.settings.winsToWin} wins takes the league. Only confirmed results count.</p>
        <Standings rows={standings} players={league.players} me={league.me} winsToWin={league.settings.winsToWin} winners={league.winners} />
      </section>

      {[...byRound.keys()]
        .sort((a, b) => b - a)
        .map((n) => {
          const list = byRound.get(n)!;
          const open = list.filter((m) => matchStatus(m) !== 'confirmed' && matchStatus(m) !== 'bye').length;
          return (
            <section key={n}>
              <details open={n === current?.number}>
                <summary>
                  <strong>{roundTitle(n)}</strong>{' '}
                  <span className="muted">
                    · {list.length} match{list.length === 1 ? '' : 'es'}
                    {open ? ` · ${open} still to confirm` : ' · all results in'}
                  </span>
                </summary>
                <table>
                  <tbody>
                    {list.map((m) => {
                      const status = matchStatus(m);
                      return (
                        <tr key={m.id}>
                          <td>
                            {name(m.playerA)} {m.playerB ? `vs ${name(m.playerB)}` : ''}
                          </td>
                          <td>
                            {status === 'unreported' ? (
                              <span className="muted">not reported</span>
                            ) : status === 'reported' ? (
                              <span className="muted">
                                {resultText(m, name, bo3)} (reported by {name(m.reportedBy!)}, not confirmed)
                              </span>
                            ) : (
                              resultText(m, name, bo3)
                            )}
                          </td>
                          {league.isCreator && running && (
                            <td>
                              <FixResult leagueId={id} match={m} names={nameRecord} bo3={bo3} />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </details>
            </section>
          );
        })}
    </>
  );
}
