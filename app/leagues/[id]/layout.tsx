import { notFound } from 'next/navigation';
import { getLeague } from '@/lib/leagueData';
import LeagueTabs from '@/components/LeagueTabs';

export default async function LeagueLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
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
