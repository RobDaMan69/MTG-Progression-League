import { RARITIES, type Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import PackWrapper from './PackWrapper';
import ManaRow from './ManaRow';

/**
 * Read-only view of a pack and its cards, for players: the booster beside its
 * numbers, with the card list folded away until asked for.
 * `hidden` replaces the card list with that message (a pack the player hasn't unlocked).
 */
export default function PackView({ pack: p, note, hidden }: { pack: Pack; note?: string; hidden?: string }) {
  const total = p.count ?? p.cards.length;
  const counts = RARITIES.map((r) => [r, p.cards.filter((c) => c.rarity === r).length] as const).filter(([, n]) => n);
  return (
    <section className="packview" id={p.id ? `p-${p.id}` : undefined}>
      <div className="pv-pack">
        <PackWrapper pack={p} />
      </div>
      <div className="pv-body">
        <h2>{p.name}</h2>
        {!p.master && <ManaRow colors={p.colors} />}
        <div className="stats">
          <div className="stat">
            <span className="k">Per pack</span>
            <span className="v">{p.size} card{p.size === 1 ? '' : 's'}</span>
          </div>
          {!hidden && (
            <div className="stat">
              <span className="k">Card list</span>
              <span className="v">{total}</span>
              {counts.length > 0 && (
                <span className="s">
                  {counts.map(([r, n], i) => (
                    <span key={r}>
                      {i > 0 && ' · '}
                      <span className={r}>{n}</span> {r}
                    </span>
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
        {note && <p className="muted">{note}</p>}
        {hidden ? (
          <p className="pv-lock">{hidden}</p>
        ) : p.master ? (
          <p className="muted">One copy of every card from the league’s other packs. Its pulls stay a surprise.</p>
        ) : (
          <details className="more">
            <summary>See the {total === 1 ? 'card' : `${total} cards`}</summary>
            {RARITIES.map((r) => {
              const cards = p.cards.filter((c) => c.rarity === r);
              return cards.length ? (
                <div key={r}>
                  <h3 className={r}>
                    {capitalize(r)} · {cards.length}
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
      </div>
    </section>
  );
}
