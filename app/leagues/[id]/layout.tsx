import { notFound } from 'next/navigation';
import { getLeague } from '@/lib/leagueData';
import LeagueTabs from '@/components/LeagueTabs';
import { requireProfile } from '@/lib/profile';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const league = await getLeague((await params).id);
  return { title: league ? `${league.name} · Progression League` : 'Progression League' };
}

export default async function LeagueLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireProfile(`/leagues/${id}`);
  const league = await getLeague(id);
  if (!league) notFound();
  return (
    <>
      <h1>{league.name}</h1>
      <LeagueTabs id={id} started={!league.inSetup} />
      {children}
    </>
  );
}
