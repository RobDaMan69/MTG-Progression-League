'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RARITIES, type Card, type Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import PackWrapper from '../PackWrapper';

export type OpenResult = { cards: Card[]; note?: string } | { error: string };

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Full-screen pack opening, one pack at a time. The pack floats to the middle
 * of the screen and waits; click it and it shakes, rips open and the cards
 * flip out. Click outside the cards and they fade away, and the next pack
 * floats in. After the last pack of a batch comes a summary of every card.
 * "Skip to summary" opens the rest without the show.
 *
 * `open(i)` opens the i-th pack on the server (or rolls a test pack).
 */
export default function RipStage({
  packs,
  open,
  from,
  onClose,
  summary = true,
}: {
  packs: Pack[];
  open: (i: number) => Promise<OpenResult>;
  /** Where the first pack was on the page, so it can float from there. */
  from?: DOMRect | null;
  onClose: () => void;
  /** Show the summary after a batch of more than one pack. */
  summary?: boolean;
}) {
  const [idx, setIdx] = useState(0);
  const [stage, setStage] = useState<'arrive' | 'ready' | 'opening' | 'rip' | 'cards' | 'leaving' | 'skipping' | 'summary'>('arrive');
  const [pulls, setPulls] = useState<Card[]>([]);
  const [all, setAll] = useState<{ card: Card; pack: string }[]>([]);
  const [msg, setMsg] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const spread = useRef<HTMLDivElement>(null);
  const pack = packs[Math.min(idx, packs.length - 1)];
  const many = packs.length > 1;

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  // 1. Float in: the first pack from its spot on the page, the next ones from below.
  useLayoutEffect(() => {
    if (stage !== 'arrive') return;
    const el = box.current;
    if (!el || still()) return setStage('ready');
    const to = el.getBoundingClientRect();
    const start =
      idx === 0 && from
        ? `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px,${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(${from.width / to.width})`
        : `translateY(${innerHeight - to.top}px) rotate(8deg)`;
    const a = el.animate(
      [{ transform: start, opacity: idx === 0 ? 1 : 0.3 }, { transform: 'translate(0,-30px) scale(1.12) rotate(-3deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }],
      { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
    a.finished.then(() => setStage('ready'), () => {});
    return () => a.cancel();
  }, [stage, idx, from]);

  // 2. Click: open on the server while the pack shakes, then rip.
  const rip = async () => {
    if (stage !== 'ready') return;
    setStage('opening');
    setMsg('');
    const shake = still()
      ? null
      : box.current!.animate({ transform: [0, -4, 4, -6, 6, -3, 3, 0].map((d) => `rotate(${d}deg)`) }, { duration: 600, iterations: Infinity });
    const r = await open(idx);
    shake?.cancel();
    if ('error' in r) {
      setMsg(r.error);
      setStage('ready');
      return;
    }
    if (r.note) setMsg(r.note);
    setPulls(r.cards);
    setAll((a) => [...a, ...r.cards.map((card) => ({ card, pack: pack.name }))]);
    if (still()) return setStage('cards');
    setStage('rip');
    try {
      await top.current!.animate(
        { transform: ['none', 'translate(110px,-140px) rotate(45deg)'], opacity: [1, 0] },
        { duration: 450, easing: 'ease-in', fill: 'forwards' },
      ).finished;
      await bottom.current!.animate({ transform: ['none', 'translateY(90px) scale(.9)'], opacity: [1, 0] }, { duration: 300, fill: 'forwards' }).finished;
    } catch {}
    setStage('cards');
  };

  // 3. Cards unfold: they fly out of the pack face down and flip over.
  useEffect(() => {
    if (stage !== 'cards' || still() || !spread.current) return;
    const midX = innerWidth / 2, midY = innerHeight / 2;
    [...spread.current.children].forEach((el, i) => {
      const r = el.getBoundingClientRect();
      el.animate(
        { transform: [`translate(${midX - (r.left + r.width / 2)}px,${midY - (r.top + r.height / 2)}px) scale(.35) rotate(${(i % 2 ? 1 : -1) * 12}deg)`, 'none'], opacity: [0, 1] },
        { duration: 650, delay: i * 70, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'backwards' },
      );
      el.querySelector('.faces')?.animate(
        { transform: ['rotateY(180deg)', 'rotateY(180deg)', 'rotateY(0deg)'] },
        { duration: 1000, delay: i * 70, easing: 'ease-in-out', fill: 'backwards' },
      );
    });
  }, [stage]);

  const finish = () => (many && summary && all.length ? setStage('summary') : onClose());

  // 4. Click outside the cards: they dissolve, then the next pack comes up.
  const leave = async () => {
    if (stage === 'summary') return onClose();
    if (stage === 'ready' || stage === 'arrive') return idx === 0 ? onClose() : finish();
    if (stage !== 'cards') return;
    setStage('leaving');
    if (!still() && spread.current) {
      await Promise.all(
        [...spread.current.children].map((el, i) =>
          el.animate(
            { transform: ['none', `translateY(-60px) scale(1.25) rotate(${(i % 2 ? 1 : -1) * 8}deg)`], opacity: [1, 0], filter: ['blur(0)', 'blur(10px)'] },
            { duration: 550, delay: i * 25, easing: 'ease-in', fill: 'forwards' },
          ).finished.catch(() => {}),
        ),
      );
    }
    if (idx + 1 < packs.length) {
      setPulls([]);
      setIdx(idx + 1);
      setStage('arrive');
    } else finish();
  };

  // Skip the show: open every pack that's left, then go to the summary.
  const skip = async () => {
    const startAt = stage === 'cards' || stage === 'leaving' ? idx + 1 : idx;
    setStage('skipping');
    setMsg('');
    const got: { card: Card; pack: string }[] = [];
    for (let i = startAt; i < packs.length; i++) {
      const r = await open(i);
      if ('error' in r) {
        setMsg(r.error);
        break;
      }
      got.push(...r.cards.map((card) => ({ card, pack: packs[i].name })));
    }
    setAll((a) => [...a, ...got]);
    setStage('summary');
  };

  const sorted = [...all].sort((a, b) => RARITIES.indexOf(b.card.rarity) - RARITIES.indexOf(a.card.rarity) || a.card.name.localeCompare(b.card.name));
  const busy = stage === 'opening' || stage === 'rip' || stage === 'skipping';

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="overlay"
      role="dialog"
      aria-modal
      aria-label={`Opening ${pack.name}`}
      onClick={(e) => {
        if (!busy && !(e.target as Element).closest('.pcard, .packstack, button, .sumgrid')) leave();
      }}
    >
      <div className="stage">
        {many && stage !== 'summary' && (
          <div className="packcount">
            Pack {idx + 1} of {packs.length}
            {!busy && (stage !== 'cards' || idx + 1 < packs.length) && (
              <button className="secondary" onClick={skip}>
                Skip to summary
              </button>
            )}
          </div>
        )}
        {(stage === 'arrive' || stage === 'ready' || stage === 'opening' || stage === 'rip') && (
          <>
            <div className="packstack" key={idx} onClick={rip}>
              <PackWrapper pack={pack} boxRef={box} topRef={top} bottomRef={bottom} />
            </div>
            <div className="prompt" aria-live="polite">
              {stage === 'opening' ? 'Opening…' : stage === 'rip' ? '' : `Click the pack to open it`}
            </div>
            {stage === 'ready' && <div className="hint">{idx === 0 ? 'or click outside to put it back' : 'or click outside to stop here'}</div>}
          </>
        )}
        {stage === 'skipping' && <div className="prompt">Opening the rest…</div>}
        {(stage === 'cards' || stage === 'leaving') && (
          <>
            <div className="spread" ref={spread}>
              {pulls.map((card, i) => (
                <div className="pcard" key={`${idx}-${card.name}-${i}`}>
                  <div className="faces">
                    <div className="face front">
                      <img src={card.img} alt={card.name} />
                    </div>
                    <div className="face back" />
                  </div>
                  <div className={'tag ' + card.rarity}>{capitalize(card.rarity)}</div>
                </div>
              ))}
            </div>
            <div className="hint">
              {idx + 1 < packs.length ? 'Click outside the cards for the next pack' : 'Click outside the cards to put them in your collection'}
            </div>
          </>
        )}
        {stage === 'summary' && (
          <div className="sumbox">
            <h2>
              You opened {new Set(all.map((a) => a.pack)).size > 1 ? `${packs.length} packs` : `${packs.length} × ${packs[0].name}`}: {all.length} cards
            </h2>
            <div className="sumgrid">
              {sorted.map(({ card, pack: from }, i) => (
                <figure key={`${card.name}-${i}`} className={card.rarity === 'rare' || card.rarity === 'mythic' ? 'hot' : ''}>
                  <img src={card.img} alt={card.name} />
                  <figcaption>
                    <span className={'tag ' + card.rarity}>{capitalize(card.rarity)}</span>
                    <small>{from}</small>
                  </figcaption>
                </figure>
              ))}
            </div>
            <button onClick={onClose}>Done</button>
          </div>
        )}
        {msg && <div className="error">{msg}</div>}
      </div>
    </div>,
    document.body,
  );
}
