import Link from 'next/link';
import { getLeague, getPackTypes } from '@/lib/leagueData';
import { describeSettings } from '@/lib/describe';
import SettingsForm from '@/components/SettingsForm';

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  const packs = await getPackTypes(id);

  if (!league.isCreator || !league.inSetup)
    return (
      <section>
        <p className="muted">
          {league.inSetup ? 'Only the league creator can change these.' : 'The league has started, so the rules are locked.'}
        </p>
        <ul>
          {describeSettings(league.settings, packs).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>
    );

  return (
    <>
      <SettingsForm
        leagueId={id}
        name={league.name}
        initial={league.settings}
        packTypes={packs.map((p) => ({ id: p.id!, name: p.name }))}
        playersJoined={league.players.length}
      />
      {packs.length === 0 && (
        <p>
          Next, <Link href={`/leagues/${id}/packs`}>design the league’s packs</Link>.
        </p>
      )}
    </>
  );
}
