'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Card, Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import PackWrapper from '../PackWrapper';

export type OpenResult = { cards: Card[]; note?: string } | { error: string };

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Full-screen pack opening. The pack floats from where it was clicked to the
 * middle of the screen and waits; click it and it shakes, rips open and the
 * cards flip out. Click anywhere outside the cards and they fade away.
 *
 * `packs` is the queue: one pack, or several opened together. `open(i)` opens
 * the i-th on the server (or rolls a test pack) and returns its cards.
 */
export default function RipStage({
  packs,
  open,
  from,
  onClose,
}: {
  packs: Pack[];
  open: (i: number) => Promise<OpenResult>;
  /** Where the pack was on the page, so it can float from there. */
  from?: DOMRect | null;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<'arrive' | 'ready' | 'opening' | 'rip' | 'cards' | 'leaving'>('arrive');
  const [pulls, setPulls] = useState<{ card: Card; pack: string }[]>([]);
  const [msg, setMsg] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const spread = useRef<HTMLDivElement>(null);
  const first = packs[0];

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  // 1. Float in from the pack's spot on the page.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || still() || !from) return setStage('ready');
    const to = el.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const s = from.width / to.width;
    el.animate(
      [
        { transform: `translate(${dx}px,${dy}px) scale(${s})` },
        { transform: 'translate(0,-30px) scale(1.12) rotate(-3deg)', offset: 0.7 },
        { transform: 'none' },
      ],
      { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)' },
    ).finished.then(() => setStage('ready'), () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Click: open on the server while the pack shakes, then rip.
  const rip = async () => {
    if (stage !== 'ready') return;
    setStage('opening');
    const shake = still()
      ? null
      : box.current!.animate({ transform: [0, -4, 4, -6, 6, -3, 3, 0].map((d) => `rotate(${d}deg)`) }, { duration: 600, iterations: Infinity });
    const got: { card: Card; pack: string }[] = [];
    let error = '';
    for (let i = 0; i < packs.length; i++) {
      const r = await open(i);
      if ('error' in r) {
        error = got.length ? `${r.error} (${i} of ${packs.length} packs opened)` : r.error;
        break;
      }
      got.push(...r.cards.map((card) => ({ card, pack: packs[i].name })));
      if (r.note) error = r.note;
    }
    shake?.cancel();
    setMsg(error);
    if (!got.length) {
      setStage('ready');
      return;
    }
    setPulls(got);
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
    const mid = innerHeight / 2;
    [...spread.current.children].forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const dx = innerWidth / 2 - (r.left + r.width / 2);
      const dy = mid - (r.top + r.height / 2);
      el.animate(
        { transform: [`translate(${dx}px,${dy}px) scale(.35) rotate(${(i % 2 ? 1 : -1) * 12}deg)`, 'none'], opacity: [0, 1] },
        { duration: 650, delay: i * 70, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'backwards' },
      );
      el.querySelector('.faces')?.animate(
        { transform: ['rotateY(180deg)', 'rotateY(180deg)', 'rotateY(0deg)'] },
        { duration: 1000, delay: i * 70, easing: 'ease-in-out', fill: 'backwards' },
      );
    });
  }, [stage]);

  // 4. Click outside the cards: they dissolve and the stage closes.
  const leave = async () => {
    if (stage === 'leaving') return;
    if (stage !== 'cards') {
      if (stage === 'ready' || stage === 'arrive') onClose();
      return;
    }
    setStage('leaving');
    if (!still() && spread.current) {
      const els = [...spread.current.children];
      await Promise.all(
        els.map((el, i) =>
          el.animate(
            { transform: ['none', `translateY(-60px) scale(1.25) rotate(${(i % 2 ? 1 : -1) * 8}deg)`], opacity: [1, 0], filter: ['blur(0)', 'blur(10px)'] },
            { duration: 550, delay: i * 25, easing: 'ease-in', fill: 'forwards' },
          ).finished.catch(() => {}),
        ),
      );
    }
    onClose();
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="overlay"
      role="dialog"
      aria-modal
      aria-label={`Opening ${first.name}`}
      onClick={(e) => {
        if (!(e.target as Element).closest('.pcard, .packstack, button')) leave();
      }}
    >
      <div className="stage">
        {stage !== 'cards' && stage !== 'leaving' && (
          <>
            <div className={packs.length > 1 ? 'packstack many' : 'packstack'} onClick={rip}>
              {packs.length > 1 && <span className="count">×{packs.length}</span>}
              <PackWrapper pack={first} boxRef={box} topRef={top} bottomRef={bottom} />
            </div>
            <div className="prompt" aria-live="polite">
              {stage === 'opening' ? 'Opening…' : stage === 'rip' ? '' : packs.length > 1 ? `Click to open ${packs.length} packs` : 'Click the pack to open it'}
            </div>
            {stage === 'ready' && <div className="hint">or click outside to put it back</div>}
          </>
        )}
        {(stage === 'cards' || stage === 'leaving') && (
          <>
            <div className="spread" ref={spread}>
              {pulls.map(({ card, pack }, i) => (
                <div className="pcard" key={`${card.name}-${i}`}>
                  <div className="faces">
                    <div className="face front">
                      <img src={card.img} alt={card.name} />
                    </div>
                    <div className="face back" />
                  </div>
                  <div className={'tag ' + card.rarity}>{capitalize(card.rarity)}</div>
                  {packs.length > 1 && <small>{pack}</small>}
                </div>
              ))}
            </div>
            <div className="hint">Click outside the cards to put them in your collection</div>
          </>
        )}
        {msg && <div className="error">{msg}</div>}
      </div>
    </div>,
    document.body,
  );
}
