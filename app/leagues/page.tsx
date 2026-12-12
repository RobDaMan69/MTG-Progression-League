import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import { myId } from '@/lib/supabase/server';
import { getMyInvites, getMyLeagues } from '@/lib/todo';
import CreateLeagueForm from '@/components/CreateLeagueForm';
import JoinForm from '@/components/JoinForm';
import InviteList from '@/components/InviteList';
import LeagueList from '@/components/LeagueList';
import ScreenHead from '@/components/ScreenHead';

export const metadata = { title: 'Leagues · Progression League' };

export default async function LeaguesPage() {
  // Both lists start loading now, alongside the profile check.
  const me = await myId();
  if (me) for (const p of [getMyLeagues(me, false), getMyInvites()]) p.catch(() => {});
  const user = await requireProfile('/leagues');
  if (!user) redirect('/login?next=/leagues');
  return (
    <>
      <ScreenHead kicker="Play" title="Leagues" />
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
