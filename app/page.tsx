import Link from 'next/link';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import CreateLeagueForm from '@/components/CreateLeagueForm';
import JoinForm from '@/components/JoinForm';
import NameForm from '@/components/NameForm';
import PackLibrary from '@/components/PackLibrary';
import { getMyPacks } from '@/lib/leagueData';
import { nextStep } from '@/lib/todo';

const STATUS = { setup: 'Setting up', active: 'In progress', complete: 'Finished' } as Record<string, string>;

export default async function Home() {
  const user = await currentUser();
  if (!user)
    return (
      <>
        <h1>Progression League</h1>
        <section>
          <p>
            Open packs your league creator designed, build decks from what you pull, play your games anywhere, and report the
            results here.
          </p>
          <p>
            <Link href="/login">Sign in</Link> to create or join a league, or try the <Link href="/workshop">pack workshop</Link>.
          </p>
        </section>
      </>
    );

  const db = await supabaseServer();
  const { data: leagues, error } = await db
    .from('leagues')
    .select('*, league_players(count)')
    .order('created_at', { ascending: false });

  const packs = await getMyPacks();
  const steps = await Promise.all((leagues ?? []).map((l: any) => nextStep(l, user.id)));

  return (
    <>
      <h1>Your packs</h1>
      <section>
        <PackLibrary packs={packs} />
      </section>
      <h1>Your leagues</h1>
      <section>
        {error && <p className="error">Your leagues couldn’t be loaded: {error.message}</p>}
        {leagues?.length ? (
          <ul className="plain">
            {leagues.map((l: any, i: number) => (
              <li key={l.id}>
                <Link href={`/leagues/${l.id}`}>{l.name}</Link>{' '}
                <span className="muted">
                  {STATUS[l.status]} · {l.league_players?.[0]?.count ?? 0} players
                  {l.creator_id === user.id ? ' · you run it' : ''}
                </span>
                <br />
                <span className={steps[i].yours ? 'todo' : 'muted'}>
                  {steps[i].yours ? '→ ' : ''}
                  {steps[i].text}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>You’re not in any leagues yet.</p>
        )}
      </section>
      <section>
        <h2>Start a league</h2>
        <CreateLeagueForm />
        <h2>Join a league</h2>
        <JoinForm />
      </section>
      <section>
        <h2>You</h2>
        <NameForm name={user.name} />
        <p className="muted">
          Signed in{user.email ? ` as ${user.email}` : ''}.
        </p>
      </section>
    </>
  );
}
