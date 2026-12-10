import Link from 'next/link';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { createLeague } from './leagues/actions';
import JoinForm from '@/components/JoinForm';
import NameForm from '@/components/NameForm';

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
  const { data: leagues } = await db
    .from('leagues')
    .select('id, name, status, creator_id, league_players(count)')
    .order('created_at', { ascending: false });

  return (
    <>
      <h1>Your leagues</h1>
      <section>
        {leagues?.length ? (
          <ul className="plain">
            {leagues.map((l: any) => (
              <li key={l.id}>
                <Link href={`/leagues/${l.id}`}>{l.name}</Link>{' '}
                <span className="muted">
                  {STATUS[l.status]} · {l.league_players?.[0]?.count ?? 0} players
                  {l.creator_id === user.id ? ' · you run it' : ''}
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
        <form action={createLeague}>
          <label>
            Name <input name="name" required maxLength={80} placeholder="Friday night league" />
          </label>{' '}
          <button>Create league</button>
        </form>
        <h2>Join a league</h2>
        <JoinForm />
      </section>
      <section>
        <h2>You</h2>
        <NameForm name={user.name} />
        <p className="muted">
          Signed in{user.email ? ` as ${user.email}` : ''}. Try packs without a league in the <Link href="/workshop">pack workshop</Link>.
        </p>
      </section>
    </>
  );
}
