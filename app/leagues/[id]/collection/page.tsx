import Link from 'next/link';
import { getLeague } from '@/lib/leagueData';
import { getCollection } from '@/lib/collection';
import CollectionView from '@/components/CollectionView';

export default async function CollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ player?: string }>;
}) {
  const { id } = await params;
  const { player } = await searchParams;
  const league = (await getLeague(id))!;
  const viewing = league.players.find((p) => p.id === player) ?? league.players.find((p) => p.id === league.me)!;
  const isMe = viewing.id === league.me;
  const { cards, packs } = await getCollection(id, viewing.id);

  const v = league.settings.visibility;
  const rule =
    league.status === 'complete' || v === 'always'
      ? null
      : v === 'after_lock'
        ? 'Other players’ cards from each round show up once decks lock for that round.'
        : 'Other players’ collections show up when the league ends.';

  return (
    <>
      <section>
        Viewing:{' '}
        {league.players.map((p, i) => (
          <span key={p.id}>
            {i ? ' · ' : ''}
            {p.id === viewing.id ? (
              <strong>{p.id === league.me ? 'Your collection' : p.name}</strong>
            ) : (
              <Link href={`/leagues/${id}/collection${p.id === league.me ? '' : `?player=${p.id}`}`}>
                {p.id === league.me ? 'Your collection' : p.name}
              </Link>
            )}
          </span>
        ))}
        {rule && <p className="muted">{rule}</p>}
      </section>
      {!isMe && !cards.length ? (
        <section>Nothing to show for {viewing.name} yet.</section>
      ) : (
        <CollectionView cards={cards} packs={packs} />
      )}
    </>
  );
}
