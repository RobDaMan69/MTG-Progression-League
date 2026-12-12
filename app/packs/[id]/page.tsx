import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getPack } from '@/lib/leagueData';
import SavedPackEditor from '@/components/SavedPackEditor';
import PackView from '@/components/PackView';
import { requireProfile } from '@/lib/profile';

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [, found] = await Promise.all([requireProfile(`/packs/${id}`), getPack(id)]);
  if (!found) notFound();
  return (
    <>
      <h1>{found.mine ? 'Edit pack' : found.pack.name}</h1>
      {found.mine ? (
        <SavedPackEditor initial={found.pack} />
      ) : (
        <>
          <p>
            <Link href="/packs">← Your packs</Link>
          </p>
          <PackView pack={found.pack} note={found.isDefault ? 'A default pack, kept up to date by its designer' : undefined} />
        </>
      )}
    </>
  );
}
