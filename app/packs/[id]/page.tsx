import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getDefaultPacks, getPack } from '@/lib/leagueData';
import SavedPackEditor from '@/components/SavedPackEditor';
import PackView from '@/components/PackView';
import { requireProfile } from '@/lib/profile';

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireProfile(`/packs/${id}`);
  const found = await getPack(id);
  if (!found) notFound();
  const isDefault = !found.mine && (await getDefaultPacks()).some((p) => p.id === id);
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
          <PackView pack={found.pack} note={isDefault ? 'A default pack, kept up to date by its designer' : undefined} />
        </>
      )}
    </>
  );
}
