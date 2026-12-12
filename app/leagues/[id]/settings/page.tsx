import { getLeague, getLeaguePacks } from '@/lib/leagueData';
import SettingsForm from '@/components/SettingsForm';
import RulesTiles from '@/components/RulesTiles';
import PackTile from '@/components/PackTile';
import { LeagueActions } from '@/components/LeagueControls';

/**
 * The league's rules. Its creator edits them until the start; everyone else
 * (and everyone once it has started) sees them at a glance, with the league's
 * packs underneath.
 */
export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [league, packs] = await Promise.all([getLeague(id).then((l) => l!), getLeaguePacks(id)]);
  const editing = league.isCreator && league.inSetup;

  return (
    <>
      {editing ? (
        <SettingsForm leagueId={id} name={league.name} initial={league.settings} playersJoined={league.players.length} />
      ) : (
        <section>
          <h2>
            Rules<span className="side">{league.inSetup ? 'Set by the host' : 'Locked'}</span>
          </h2>
          <RulesTiles settings={league.settings} packs={packs.filter((p) => !p.master)} />
        </section>
      )}
      {!league.inSetup && packs.length > 0 && (
        <section>
          <h2>
            Packs<span className="side">{packs.filter((p) => !p.master).length}</span>
          </h2>
          <div className="shelf">
            {packs.map((p) => (
              <PackTile key={p.id} pack={p} href={`/leagues/${id}/packs#p-${p.id}`} />
            ))}
          </div>
        </section>
      )}
      {(league.inSetup || league.isCreator) && (
        <LeagueActions leagueId={id} isCreator={league.isCreator} me={league.me} name={league.name} started={!league.inSetup} />
      )}
    </>
  );
}
