import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import CreateLeagueForm from '@/components/CreateLeagueForm';
import JoinForm from '@/components/JoinForm';
import InviteList from '@/components/InviteList';
import LeagueList from '@/components/LeagueList';

export const metadata = { title: 'Leagues · Progression League' };

export default async function LeaguesPage() {
  const user = await requireProfile('/leagues');
  if (!user) redirect('/login?next=/leagues');
  return (
    <>
      <h1>Leagues</h1>
      <InviteList />
      <section>
        <h2>All your leagues</h2>
        <LeagueList me={user.id} />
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
