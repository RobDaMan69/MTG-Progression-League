import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import type { PackCase } from '@/lib/leagueData';
import PackWrapper from './PackWrapper';

/** A case (folder of packs) shown as a stack of boosters, the front one with the first pack's art. */
export default function CaseTile({ c, packs }: { c: PackCase; packs: Map<string, Pack> }) {
  const inside = c.packIds.map((id) => packs.get(id)).filter(Boolean) as Pack[];
  const cover = inside.find((p) => p.cover)?.cover;
  return (
    <Link href={`/packs/cases/${c.id}`} className="packlink case-tile" title={`Open ${c.name}`}>
      <PackWrapper pack={{ name: c.name, cover }} />
      <span className="packmeta">
        Case · <b>{inside.length}</b> pack{inside.length === 1 ? '' : 's'}
      </span>
    </Link>
  );
}
