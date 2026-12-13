'use client';
import { RARITIES, type Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import Modal from './Modal';

/** Every card a pack can contain, rarest first, in a pop-up. */
export default function PackContents({ pack, onClose }: { pack: Pack; onClose: () => void }) {
  const groups = [...RARITIES].reverse().map((r) => ({
    r,
    cards: pack.cards.filter((c) => c.rarity === r).sort((a, b) => a.name.localeCompare(b.name)),
  }));
  return (
    <Modal title={`${pack.name}: what's inside`} onClose={onClose}>
      <p className="muted">
        {pack.cards.length} card{pack.cards.length === 1 ? '' : 's'}. Each pack gives {pack.size}
        {RARITIES.some((r) => pack.odds[r].g)
          ? `, including at least ${RARITIES.filter((r) => pack.odds[r].g)
              .map((r) => `${pack.odds[r].g} ${r}`)
              .join(', ')}`
          : ''}
        .
      </p>
      {groups
        .filter((g) => g.cards.length)
        .map((g) => (
          <div key={g.r}>
            <h3 className={g.r}>
              {capitalize(g.r)} ({g.cards.length})
            </h3>
            <div className="grid">
              {g.cards.map((c) => (
                <img key={c.name} src={c.img} alt={c.name} title={c.name} loading="lazy" />
              ))}
            </div>
          </div>
        ))}
    </Modal>
  );
}
