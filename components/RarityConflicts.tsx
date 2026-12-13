'use client';
import { RARITIES, type Rarity } from '@/lib/packs';
import type { Conflict } from '@/lib/rarityCheck';

const cap = (r: string) => r[0].toUpperCase() + r.slice(1);

/** Where a card's rarities differ, with a button per rarity to make it that one in every pack. */
export default function RarityConflicts({
  conflicts,
  packName,
  canChange,
  onFix,
  busy,
}: {
  conflicts: Conflict[];
  /** A pack's name by number (-1 is the pack being edited). */
  packName: (n: number) => string;
  /** Whether a pack's cards can be changed by you. */
  canChange: (n: number) => boolean;
  onFix: (name: string, rarity: Rarity) => void;
  busy?: string | null;
}) {
  return (
    <ul className="rc-list">
      {conflicts.map((c) => {
        const stuck = Object.values(c.by).flat().filter((n) => !canChange(n));
        return (
          <li key={c.name} className="rc-row">
            <strong className="rc-name">{c.name}</strong>
            <span className="rc-by">
              {RARITIES.filter((r) => c.by[r]).map((r) => {
                const names = c.by[r]!.map(packName);
                return (
                  <span key={r} className="rc-in">
                    <b className={'rar ' + r}>{cap(r)}</b> in {names.slice(0, 3).join(', ')}
                    {names.length > 3 && ` +${names.length - 3} more`}
                  </span>
                );
              })}
            </span>
            <span className="rc-fix">
              <span className="muted">Make it</span>
              {RARITIES.filter((r) => c.by[r]).map((r) => (
                <button key={r} type="button" className="small secondary" disabled={busy === c.name} onClick={() => onFix(c.name, r)}>
                  {cap(r)}
                </button>
              ))}
              {stuck.length > 0 && <span className="muted rc-note">Default packs keep theirs</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
