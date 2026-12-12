import { getLeague, getLeaguePacks } from '@/lib/leagueData';
import SettingsForm from '@/components/SettingsForm';
import RulesTiles from '@/components/RulesTiles';

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [league, packs] = await Promise.all([getLeague(id).then((l) => l!), getLeaguePacks(id)]);

  if (!league.isCreator || !league.inSetup)
    return (
      <section>
        <h2>
          Rules<span className="side">{league.inSetup ? 'Set by the league creator' : 'Locked'}</span>
        </h2>
        <RulesTiles settings={league.settings} packs={packs} />
      </section>
    );

  return (
    <SettingsForm
      leagueId={id}
      name={league.name}
      initial={league.settings}
      packNames={packs.map((p) => p.name)}
      playersJoined={league.players.length}
    />
  );
}
