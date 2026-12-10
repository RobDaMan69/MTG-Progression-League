'use client';
import { useEffect, useRef, useState } from 'react';
import type { Card, Pack } from '@/lib/packs';
import { rollPack } from '@/lib/roll';
import PackWrapper from './PackWrapper';

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Test-pack opener. Rolls in the browser for now: step 3 moves real
 * pack opening to the server. Remount (key) to reset when the pack changes.
 */
export default function Opener({ pack }: { pack: Pack }) {
  const [stage, setStage] = useState<'idle' | 'ripping' | 'cards'>('idle');
  const [pull, setPull] = useState<Card[]>([]);
  const [note, setNote] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const cardsBox = useRef<HTMLDivElement>(null);

  const open = () => {
    const out = rollPack(pack.cards, pack.size, pack.odds);
    setNote(
      out.length < pack.size
        ? `Only ${out.length} of ${pack.size} cards could be filled. Add more cards or adjust the odds.`
        : '',
    );
    setPull(out);
    setStage(reducedMotion() ? 'cards' : 'ripping');
  };

  useEffect(() => {
    if (stage !== 'ripping') return;
    let live = true;
    (async () => {
      const b = box.current!, t = top.current!, bt = bottom.current!;
      b.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await b.animate({ transform: [0, -4, 4, -6, 6, 0].map((d) => `rotate(${d}deg)`) }, { duration: 700 }).finished;
      if (!live) return;
      await t.animate(
        { transform: ['none', 'translate(90px,-110px) rotate(40deg)'], opacity: [1, 0] },
        { duration: 500, easing: 'ease-in', fill: 'forwards' },
      ).finished;
      if (!live) return;
      await bt.animate({ transform: ['none', 'translateY(60px)'], opacity: [1, 0] }, { duration: 350, fill: 'forwards' })
        .finished;
      if (live) setStage('cards');
    })().catch(() => {}); // animations are cancelled on unmount
    return () => {
      live = false;
    };
  }, [stage]);

  useEffect(() => {
    if (stage !== 'cards' || reducedMotion() || !cardsBox.current) return;
    [...cardsBox.current.children].forEach((c, i) =>
      c.animate(
        { transform: ['translateY(-80px) scale(.2) rotateY(720deg)', 'none'], opacity: [0, 1] },
        { duration: 900, delay: i * 90, easing: 'ease-out', fill: 'backwards' },
      ),
    );
  }, [stage, pull]);

  return (
    <section>
      <button onClick={open} disabled={stage === 'ripping'}>
        Open a test pack
      </button>
      <p role="status">{note}</p>
      <div className="grid" ref={cardsBox}>
        {stage === 'ripping' && <PackWrapper pack={pack} boxRef={box} topRef={top} bottomRef={bottom} />}
        {stage === 'cards' &&
          pull.map((c, i) => (
            <div key={`${c.name}-${i}`}>
              <img src={c.img} alt={c.name} />
              <div className={'tag ' + c.rarity}>{capital(c.rarity)}</div>
            </div>
          ))}
      </div>
    </section>
  );
}
