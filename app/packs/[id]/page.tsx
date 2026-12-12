import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getPack } from '@/lib/leagueData';
import SavedPackEditor from '@/components/SavedPackEditor';
import PackView from '@/components/PackView';
import { requireProfile } from '@/lib/profile';
import ScreenHead from '@/components/ScreenHead';

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [, found] = await Promise.all([requireProfile(`/packs/${id}`), getPack(id)]);
  if (!found) notFound();
  return (
    <>
      {!found.mine && (
        <Link href="/packs" className="backlink">
          Packs
        </Link>
      )}
      <ScreenHead kicker={found.mine ? 'Pack designer' : found.isDefault ? 'Default pack' : 'Pack'} title={found.mine ? 'Edit pack' : found.pack.name} />
      {found.mine ? <SavedPackEditor initial={found.pack} /> : <PackView pack={found.pack} note={found.isDefault ? 'Kept up to date by its designer.' : undefined} />}
    </>
  );
}
