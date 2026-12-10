import { headers } from 'next/headers';
import { getLeague, getLeaguePacks } from '@/lib/leagueData';
import { describeSettings } from '@/lib/describe';
import { LeagueActions, PlayerButton, InviteBox } from '@/components/LeagueControls';

export default async function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  const packs = await getLeaguePacks(id);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const s = league.settings;
  const short = league.players.length < s.minPlayers;

  return (
    <>
      <section>
        <h2>Players ({league.players.length} of up to {s.maxPlayers})</h2>
        <ul className="plain">
          {league.players.map((p) => (
            <li key={p.id}>
              {p.name}
              {p.id === league.creator_id && <span className="muted"> · runs the league</span>}
              {p.id === league.me && p.id !== league.creator_id && <span className="muted"> · you</span>}{' '}
              {league.inSetup && league.isCreator && p.id !== league.me && <PlayerButton leagueId={id} userId={p.id} label="Remove" />}
            </li>
          ))}
        </ul>
        {short && <p className="muted">At least {s.minPlayers} players are needed to start.</p>}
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
