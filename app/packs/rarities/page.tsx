import Link from 'next/link';
import { getRarityIndex } from '@/lib/leagueData';
import { findConflicts } from '@/lib/rarityCheck';
import { requireProfile } from '@/lib/profile';
import ScreenHead from '@/components/ScreenHead';
import RarityFixer from '@/components/RarityFixer';

/** Every card that has a different rarity in different packs (yours and the default packs). */
export default async function RaritiesPage() {
  await requireProfile('/packs/rarities');
  const index = await getRarityIndex();
  const conflicts = findConflicts(index.cards);
  const cards = new Set(index.cards.map((c) => c[0])).size;
  return (
    <>
      <Link href="/packs" className="backlink">
        Packs
      </Link>
      <ScreenHead kicker="Collection" title="Rarity check" />
      <section className="rarecheck">
        <h3>
          {conflicts.length
            ? `⚠ ${conflicts.length} card${conflicts.length === 1 ? ' has' : 's have'} more than one rarity`
            : `✓ Every card has the same rarity in every pack`}
        </h3>
        <p className="muted">
          {cards} cards across {index.packs.length} pack{index.packs.length === 1 ? '' : 's'} (yours and the default packs).
          {conflicts.length > 0 && ' Pick a rarity to give the card that rarity in all your packs.'}
        </p>
        {conflicts.length > 0 && <RarityFixer conflicts={conflicts} packs={index.packs} />}
      </section>
    </>
  );
}
