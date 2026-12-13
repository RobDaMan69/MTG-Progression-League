'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Rarity } from '@/lib/packs';
import type { Conflict, RarityIndex } from '@/lib/rarityCheck';
import { setRarityEverywhere } from '@/app/packs/actions';
import RarityConflicts from './RarityConflicts';

/** The rarity check page's list: a rarity button gives the card that rarity in all your packs. */
export default function RarityFixer({ conflicts, packs }: { conflicts: Conflict[]; packs: RarityIndex['packs'] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const fix = async (name: string, rarity: Rarity) => {
    setBusy(name);
    const r = await setRarityEverywhere(name, rarity);
    setMsg(r.ok ? `${name} is now ${rarity} in ${r.changed} more pack${r.changed === 1 ? '' : 's'}.` : 'Not changed: ' + r.error);
    router.refresh();
    setBusy(null);
  };
  return (
    <>
      {msg && (
        <p role="status" className="banner">
          {msg}
        </p>
      )}
      <RarityConflicts
        conflicts={conflicts}
        packName={(n) => packs[n]?.name ?? 'a pack'}
        canChange={(n) => !!packs[n]?.mine}
        onFix={fix}
        busy={busy}
      />
    </>
  );
}
