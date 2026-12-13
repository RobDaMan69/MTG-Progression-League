import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import PackWrapper from './PackWrapper';
import ManaRow from './ManaRow';

/** A pack on a shelf: the booster (its name is printed on it) and how many cards it holds. */
export default function PackTile({ pack: p, href, title }: { pack: Pack; href: string; title?: string }) {
  return (
    <Link href={href} className="packlink" title={title ?? p.name}>
      <PackWrapper pack={p} />
      <PackMeta pack={p} />
      <ManaRow colors={p.colors} />
    </Link>
  );
}

export function PackMeta({ pack: p }: { pack: Pick<Pack, 'size' | 'count' | 'cards'> }) {
  return (
    <span className="packmeta">
      <b>{p.size}</b> per pack · <b>{p.count ?? p.cards.length}</b> card{(p.count ?? p.cards.length) === 1 ? '' : 's'}
    </span>
  );
}
