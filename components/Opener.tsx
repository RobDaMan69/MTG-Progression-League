'use client';
import { useEffect, useRef, useState } from 'react';
import type { Card, Pack } from '@/lib/packs';
import { rollPack } from '@/lib/roll';
import PackWrapper from './PackWrapper';

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export type Roll = () => Promise<{ cards: Card[]; note?: string } | { error: string }>;

/** A test roll in the browser, for the pack designer. */
const testRoll = (pack: Pack): Roll => async () => {
  const cards = rollPack(pack.cards, pack.size, pack.odds);
  return {
    cards,
    note: cards.length < pack.size ? `Only ${cards.length} of ${pack.size} cards could be filled. Add more cards or adjust the odds.` : '',
  };
};

/**
 * Pack opening: the wrapper shakes, the top rips off and the cards spin out.
 * Without `roll` it opens a test pack in the browser; with `roll` the cards come from the server.
 */
export default function Opener({
  pack,
  roll,
  label = 'Open a test pack',
  disabled = false,
  plain = false,
  once = false,
  onOpened,
}: {
  pack: Pack;
  roll?: Roll;
  label?: string;
  disabled?: boolean;
  plain?: boolean;
  /** Hide the button after a successful open (real packs open once). */
  once?: boolean;
  onOpened?: () => void;
}) {
  const [stage, setStage] = useState<'idle' | 'waiting' | 'ripping' | 'cards'>('idle');
  const [pull, setPull] = useState<Card[]>([]);
  const [note, setNote] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const cardsBox = useRef<HTMLDivElement>(null);

  const open = async () => {
    setStage('waiting');
    setNote('');
    const r = await (roll ?? testRoll(pack))();
    if ('error' in r) {
      setNote(r.error);
      setStage('idle');
      return;
    }
    setNote(r.note ?? '');
    setPull(r.cards);
    setStage(reducedMotion() ? 'cards' : 'ripping');
    onOpened?.();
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
      await bt.animate({ transform: ['none', 'translateY(60px)'], opacity: [1, 0] }, { duration: 350, fill: 'forwards' }).finished;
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

  const body = (
    <>
      {!(once && (stage === 'ripping' || stage === 'cards')) && (
        <button onClick={open} disabled={disabled || stage === 'waiting' || stage === 'ripping'}>
          {stage === 'waiting' ? 'Opening…' : label}
        </button>
      )}
      <p role="status" className={note && roll ? 'error' : ''}>
        {note}
      </p>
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
    </>
  );
  return plain ? body : <section>{body}</section>;
}
