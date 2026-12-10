import { GROUPS, groupOf, type DeckList } from '@/lib/deck';

interface Info {
  img?: string;
  type_line?: string | null;
  cmc?: number | null;
}

/**
 * The deck as card images: a column per card type, each card stacked so its
 * name shows, with the copy count on it. Hover (or tap) a card to see all of it.
 */
export default function DeckVisual({ deck, info }: { deck: DeckList; info: Record<string, Info> }) {
  const names = Object.keys(deck).filter((n) => deck[n] > 0);
  return (
    <div className="visual">
      {GROUPS.map((g) => {
        const list = names
          .filter((n) => groupOf(info[n]?.type_line ?? '') === g)
          .sort((a, b) => (info[a]?.cmc ?? 0) - (info[b]?.cmc ?? 0) || a.localeCompare(b));
        if (!list.length) return null;
        return (
          <div className="col" key={g}>
            <h3>
              {g} ({list.reduce((n, x) => n + deck[x], 0)})
            </h3>
            <div className="stack">
              {list.map((n) => (
                <div className="c" key={n} tabIndex={0}>
                  {info[n]?.img ? <img src={info[n]!.img} alt={n} loading="lazy" /> : <div className="noimg">{n}</div>}
                  {deck[n] > 1 && <span className="q">×{deck[n]}</span>}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
