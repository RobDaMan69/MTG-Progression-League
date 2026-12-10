import { headers } from 'next/headers';
import Link from 'next/link';
import { getLeague, getLeaguePacks, getRoundProgress } from '@/lib/leagueData';
import { settingsProblems } from '@/lib/settings';
import StartLeague from '@/components/StartLeague';
import { describeSettings } from '@/lib/describe';
import { LeagueActions, PlayerButton, InviteBox } from '@/components/LeagueControls';

export default async function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  const packs = await getLeaguePacks(id, !league.inSetup);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const s = league.settings;
  const short = league.players.length < s.minPlayers;
  const progress = league.inSetup ? null : await getRoundProgress(id);
  const STATE: Record<string, string> = {
    opening: 'Opening packs',
    building: 'Building decks',
    playing: 'Playing matches',
    complete: 'Complete',
  };
  const startProblems = [
    ...(short ? [`At least ${s.minPlayers} players need to join (${league.players.length} so far).`] : []),
    ...(packs.length ? [] : ['Choose at least one pack on the Packs tab.']),
    ...packs.filter((p) => !p.cards.length).map((p) => `The pack “${p.name}” has no cards yet.`),
    ...settingsProblems(s, league.players.length),
  ];

  return (
    <>
      {league.isCreator && league.inSetup && <StartLeague leagueId={id} problems={startProblems} />}
      {league.round && (
        <section>
          <h2>
            Round {league.round.number}: {STATE[league.round.state]}
          </h2>
          {league.round.state === 'opening' && (
            <p>
              <Link href={`/leagues/${id}/open`}>Open your packs</Link> and <Link href={`/leagues/${id}/deck`}>build your deck</Link>.
              You can start building before you’ve opened everything, and change your deck until you lock it.
            </p>
          )}
          {league.round.state === 'building' && (
            <p>
              <Link href={`/leagues/${id}/deck`}>Build your deck</Link>, save it, and lock it when you’re happy with it.
            </p>
          )}
          {league.round.state === 'playing' && (
            <p>
              Everyone has locked their deck. Match pairings and result reporting come in the next update. Meanwhile you can{' '}
              <Link href={`/leagues/${id}/deck`}>copy your deck list</Link> for Cockatrice or SpellTable.
            </p>
          )}
          {(league.round.state === 'opening' || league.round.state === 'building') && progress && (
            <p className="muted">
              {(() => {
                const waiting = league.players.filter((p) => !progress.get(p.id)?.locked).map((p) => p.name);
                return waiting.length
                  ? `Matches start once everyone has locked their deck. Waiting for: ${waiting.join(', ')}.`
                  : 'Everyone has locked their deck.';
              })()}
            </p>
          )}
        </section>
      )}
      <section>
        <h2>Players ({league.players.length} of up to {s.maxPlayers})</h2>
        <ul className="plain">
          {league.players.map((p) => (
            <li key={p.id}>
              {p.name}
              {p.id === league.creator_id && <span className="muted"> · runs the league</span>}
              {p.id === league.me && p.id !== league.creator_id && <span className="muted"> · you</span>}
              {progress?.get(p.id) && league.round?.state === 'opening' && (
                <span className="muted">
                  {' '}
                  · opened {progress.get(p.id)!.opened} of {progress.get(p.id)!.allowed} packs
                  {progress.get(p.id)!.locked ? ' · deck locked' : progress.get(p.id)!.hasDeck ? ' · deck saved' : ''}
                </span>
              )}
              {progress?.get(p.id) && league.round?.state === 'building' && (
                <span className="muted">
                  {' '}
                  · {progress.get(p.id)!.locked ? 'deck locked' : progress.get(p.id)!.hasDeck ? 'deck saved' : 'building a deck'}
                </span>
              )}{' '}
              {league.inSetup && league.isCreator && p.id !== league.me && <PlayerButton leagueId={id} userId={p.id} label="Remove" />}
            </li>
          ))}
        </ul>
        {short && league.inSetup && <p className="muted">At least {s.minPlayers} players are needed to start.</p>}
        {league.inSetup && <InviteBox leagueId={id} code={league.invite_code} link={`${origin}/join/${league.invite_code}`} canRenew={league.isCreator} />}
      </section>
      <section>
        <h2>Rules</h2>
        <ul>
          {describeSettings(s, packs).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {league.inSetup ? (
          <p className="muted">
            {league.isCreator
              ? 'You can change these on the Settings tab until the league starts.'
              : 'The league creator can still change these until the league starts.'}
          </p>
        ) : null}
      </section>
      {league.inSetup && <LeagueActions leagueId={id} isCreator={league.isCreator} me={league.me} />}
    </>
  );
}
