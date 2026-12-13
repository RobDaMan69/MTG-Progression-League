import { MANA, MANA_NAMES } from '@/lib/packs';

/**
 * The five mana symbols under a pack: the pack's colours in full, the rest
 * greyed out. Official symbols (public/mana, from Scryfall), served by the site.
 */
export default function ManaRow({ colors = '' }: { colors?: string }) {
  const on = MANA.filter((m) => colors.includes(m));
  return (
    <span className="manarow" role="img" aria-label={on.length ? on.map((m) => MANA_NAMES[m]).join(', ') : 'No colours'}>
      {MANA.map((m) => (
        <img key={m} src={`/mana/${m}.svg`} alt="" width={18} height={18} className={colors.includes(m) ? 'on' : 'off'} />
      ))}
    </span>
  );
}
