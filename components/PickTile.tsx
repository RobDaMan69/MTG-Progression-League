import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import PackWrapper from './PackWrapper';
import ManaRow from './ManaRow';

/** A pack you can tick (for a league or a case): a ring and a badge when it's in, dimmed when it's not. */
export default function PickTile({ pack: p, on, mine, onChange }: { pack: Pack; on: boolean; mine: boolean; onChange: (on: boolean) => void }) {
  const n = p.count ?? p.cards.length;
  return (
    <label className={'packlink' + (on ? ' on' : '')} title={on ? `Take out ${p.name}` : `Add ${p.name}`}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={p.name} />
      <span className="tick" aria-hidden>
        {on ? '✓' : ''}
      </span>
      <PackWrapper pack={p} />
      <span className="packmeta">
        <b>{n}</b> card{n === 1 ? '' : 's'} · <Link href={`/packs/${p.id}`}>{mine ? 'Edit' : 'See'}</Link>
      </span>
      <ManaRow colors={p.colors} />
    </label>
  );
}
