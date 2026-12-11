'use client';
import { useRef, useState } from 'react';
import type { Pack } from '@/lib/packs';
import { rollPack } from '@/lib/roll';
import RipStage from './opening/RipStage';
import { OPENER_NOTE } from './PackEditorSkeleton';

/** The pack designer's test opener: rolls in the browser and opens it on the stage. Nothing is saved. */
export default function Opener({ pack }: { pack: Pack }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<DOMRect | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="pe-open">
      <button
        ref={button}
        disabled={!pack.cards.length}
        onClick={() => {
          setFrom(button.current?.getBoundingClientRect() ?? null);
          setOpen(true);
        }}
      >
        Open a test pack
      </button>
      <span className="muted">{OPENER_NOTE}</span>
      {open && (
        <RipStage
          packs={[pack]}
          from={from}
          onClose={() => setOpen(false)}
          open={async () => {
            const cards = rollPack(pack.cards, pack.size, pack.odds);
            return {
              cards,
              note:
                cards.length < pack.size
                  ? `Only ${cards.length} of ${pack.size} cards could be filled. Add more cards or adjust the odds.`
                  : undefined,
            };
          }}
        />
      )}
    </div>
  );
}
