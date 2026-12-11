import Link from 'next/link';
import { requireProfile } from '@/lib/profile';
import CreateLeagueForm from '@/components/CreateLeagueForm';
import JoinForm from '@/components/JoinForm';
import InviteList from '@/components/InviteList';
import LeagueList from '@/components/LeagueList';

export default async function Home() {
  const user = await requireProfile('/');
  if (!user)
    return (
      <section className="hero">
        <h1>Open packs. Build decks. Climb the league.</h1>
        <p>
          Open packs your league creator designed, build decks from what you pull, play your games anywhere, and report the
          results here.
        </p>
        <p>
          <Link href="/login" className="button">
            Sign in
          </Link>{' '}
          or try the <Link href="/workshop">pack workshop</Link>.
        </p>
      </section>
    );

  return (
    <>
      <h1>Welcome back, {user.name}</h1>
      <InviteList />
      <section>
        <h2>Your active leagues</h2>
        <LeagueList me={user.id} active />
      </section>
      <div className="twocol">
        <section>
          <h2>Start a league</h2>
          <CreateLeagueForm />
        </section>
        <section>
          <h2>Join a league</h2>
          <JoinForm />
        </section>
      </div>
    </>
  );
}
