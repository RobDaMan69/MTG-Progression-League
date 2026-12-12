import { RARITIES, type Pack } from '@/lib/packs';
import PackWrapper from './PackWrapper';

/** Read-only view of a pack and its cards, for players. */
/** `hidden` replaces the card list with that message (a pack the player hasn't unlocked). */
export default function PackView({ pack: p, note, hidden }: { pack: Pack; note?: string; hidden?: string }) {
  return (
    <section>
      <div className="grid">
        <PackWrapper pack={p} />
      </div>
      <p style={{ textAlign: 'center' }}>
        {p.size} cards per pack{hidden ? '' : `, drawn from ${p.count ?? p.cards.length} cards`}
        {note ? ` · ${note}` : ''}
      </p>
      {hidden ? (
        <p className="muted" style={{ textAlign: 'center' }}>
          🔒 {hidden}
        </p>
      ) : p.master ? (
        <p className="muted" style={{ textAlign: 'center' }}>
          One copy of every card from the league’s other packs.
        </p>
      ) : (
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
      )}
    </section>
  );
}
