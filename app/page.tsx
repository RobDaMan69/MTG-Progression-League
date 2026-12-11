import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { requireProfile } from '@/lib/profile';
import CreateLeagueForm from '@/components/CreateLeagueForm';
import JoinForm from '@/components/JoinForm';
import Avatar from '@/components/Avatar';
import { AnswerInvite } from '@/components/Invites';
import PackLibrary from '@/components/PackLibrary';
import { getMyPacks } from '@/lib/leagueData';
import { nextStep } from '@/lib/todo';

const STATUS = { setup: 'Setting up', active: 'In progress', complete: 'Finished' } as Record<string, string>;

export default async function Home() {
  const user = await requireProfile('/');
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
  const { data: invites } = await db.rpc('my_invites');
  const steps = await Promise.all((leagues ?? []).map((l: any) => nextStep(l, user.id)));

  return (
    <>
      {(invites ?? []).length > 0 && (
        <>
          <h1>Invites</h1>
          <section>
            <ul className="plain players">
              {(invites as any[]).map((i) => (
                <li key={i.league_id} className="person">
                  <Avatar art={i.invited_by_art} name={i.invited_by_name ?? '?'} size={44} />
                  <span style={{ flex: 1 }}>
                    <strong>{i.invited_by_name}</strong> invited you to <strong>{i.league_name}</strong>
                    <span className="muted">
                      {' '}
                      · {i.players} player{i.players === 1 ? '' : 's'} so far
                    </span>
                  </span>
                  <span>
                    <AnswerInvite leagueId={i.league_id} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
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
        <div className="person">
          <Avatar art={user.avatar} name={user.name} size={56} />
          <span>
            <strong>{user.name}</strong> <Link href="/welcome?next=/">Change your name or picture</Link>
          </span>
        </div>
        <p className="muted">
          Signed in{user.email ? ` as ${user.email}` : ''}.
        </p>
      </section>
    </>
  );
}
