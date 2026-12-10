import { RARITIES, type Pack } from '@/lib/packs';
import PackWrapper from './PackWrapper';

/** Read-only view of a pack and its cards, for players. */
export default function PackView({ pack: p, note }: { pack: Pack; note?: string }) {
  return (
    <section>
      <div className="grid">
        <PackWrapper pack={p} />
      </div>
      <p style={{ textAlign: 'center' }}>
        {p.size} cards per pack, drawn from {p.cards.length} cards{note ? ` · ${note}` : ''}
      </p>
      <details>
        <summary>See the cards</summary>
        {RARITIES.map((r) => {
          const cards = p.cards.filter((c) => c.rarity === r);
          return cards.length ? (
            <div key={r}>
              <h3 className={r}>
                {r[0].toUpperCase() + r.slice(1)} ({cards.length})
              </h3>
              <div className="grid">
                {cards.map((c) => (
                  <img key={c.name} src={c.img} alt={c.name} loading="lazy" />
                ))}
              </div>
            </div>
          ) : null;
        })}
      </details>
    </section>
  );
}
