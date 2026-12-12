'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** The real Magic card back, shown while cards spin. Same URL as `.pcard .back` in screens.css. */
const CARD_BACK = 'https://backs.scryfall.io/normal/0/a/0aeebaf5-8c7d-4636-9e82-8c27447861f7.jpg';
import { createPortal } from 'react-dom';
import { RARITIES, type Card, type Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import { burst, sounds } from '@/lib/fx';
import PackWrapper from '../PackWrapper';

export type OpenResult = { cards: Card[]; note?: string } | { error: string };

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The cut runs from the left edge 62% down to the right edge 34% down. */
const CUT_L = 62, CUT_R = 34;

/**
 * Full-screen pack opening, one pack at a time. The pack floats to the middle
 * of the screen and waits; click it and it powers up, a slash of light cuts
 * across it, the two halves fall apart and the cards fly out and flip over
 * (rares and mythics light up). Click outside the cards and they fade away,
 * and the next pack floats in. After the last pack of a batch comes a summary
 * of every card. "Skip to summary" opens the rest without the show.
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
  const pieceA = useRef<HTMLDivElement>(null);
  const pieceB = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const spread = useRef<HTMLDivElement>(null);
  const sfx = useRef<ReturnType<typeof sounds> | null>(null);
  const pack = packs[Math.min(idx, packs.length - 1)];
  const many = packs.length > 1;

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Load the card back now, so it is ready before the first card flips.
    new Image().src = CARD_BACK;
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
      [{ transform: start, opacity: idx === 0 ? 1 : 0.3 }, { transform: 'translate(0,-24px) scale(1.1) rotate(-2deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }],
      { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
    a.finished.then(() => setStage('ready'), () => {});
    return () => a.cancel();
  }, [stage, idx, from]);

  // 2. Click: the pack powers up while it opens on the server, then the slash.
  const rip = async () => {
    if (stage !== 'ready') return;
    setStage('opening');
    setMsg('');
    const quiet = still();
    if (!sfx.current && !quiet) sfx.current = sounds();
    sfx.current?.resume();
    sfx.current?.charge();
    const charge = quiet
      ? null
      : box.current!.animate(
          { transform: ['none', 'scale(1.04) rotate(-.6deg)', 'scale(1.05) rotate(.6deg)', 'scale(1.06) rotate(-.6deg)', 'scale(1.06)'] },
          { duration: 520, easing: 'ease-in', fill: 'forwards' },
        );
    const [r] = await Promise.all([open(idx), quiet ? null : wait(520)]);
    if ('error' in r) {
      charge?.cancel();
      setMsg(r.error);
      setStage('ready');
      return;
    }
    if (r.note) setMsg(r.note);
    setPulls(r.cards);
    setAll((a) => [...a, ...r.cards.map((card) => ({ card, pack: pack.name }))]);
    if (quiet) return setStage('cards');
    setStage('rip');
    try {
      // The slash: a line of light drawn across the pack, a beat's pause, then the halves part.
      sfx.current?.slash();
      await line.current!.animate(
        { transform: ['scaleX(0)', 'scaleX(1)'], opacity: [1, 1] },
        { duration: 150, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' },
      ).finished;
      await wait(110);
      const rect = box.current!.getBoundingClientRect();
      burst(rect.left + rect.width / 2, rect.top + (rect.height * (CUT_L + CUT_R)) / 200, 22);
      flash.current!.animate({ opacity: [0.95, 0], transform: ['scale(.6)', 'scale(1.6)'] }, { duration: 480, easing: 'ease-out', fill: 'forwards' });
      line.current!.animate({ opacity: [1, 0] }, { duration: 380, easing: 'ease-out', fill: 'forwards' });
      charge?.cancel();
      const part = { duration: 700, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' as const };
      await Promise.all([
        pieceA.current!.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(46px,-70px) rotate(-7deg)', opacity: 1, offset: 0.35 },
            { transform: 'translate(110px,-170px) rotate(-15deg)', opacity: 0, offset: 0.75 },
            { transform: 'translate(130px,-200px) rotate(-17deg)', opacity: 0 },
          ],
          part,
        ).finished,
        pieceB.current!.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(-40px,62px) rotate(6deg)', opacity: 1, offset: 0.35 },
            { transform: 'translate(-100px,160px) rotate(12deg)', opacity: 0, offset: 0.75 },
            { transform: 'translate(-120px,190px) rotate(14deg)', opacity: 0 },
          ],
          part,
        ).finished,
        wait(480).then(() => setStage('cards')),
      ]);
    } catch {
      setStage('cards');
    }
  };

  // 3. Cards fly out of the cut face down, flip over, and rares and mythics light up.
  useEffect(() => {
    if (stage !== 'cards' || still() || !spread.current) return;
    const midX = innerWidth / 2, midY = innerHeight / 2;
    const timers: ReturnType<typeof setTimeout>[] = [];
    [...spread.current.children].forEach((el, i) => {
      const r = el.getBoundingClientRect();
      el.animate(
        { transform: [`translate(${midX - (r.left + r.width / 2)}px,${midY - (r.top + r.height / 2)}px) scale(.3) rotate(${(i % 2 ? 1 : -1) * 14}deg)`, 'none'], opacity: [0, 1] },
        { duration: 620, delay: i * 60, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'backwards' },
      );
      el.querySelector('.faces')?.animate(
        { transform: ['rotateY(180deg)', 'rotateY(180deg)', 'rotateY(0deg)'] },
        { duration: 950, delay: i * 60, easing: 'ease-in-out', fill: 'backwards' },
      );
      const rar = el.getAttribute('data-rarity');
      if (rar === 'rare' || rar === 'mythic') timers.push(setTimeout(() => sfx.current?.shimmer(rar === 'mythic'), i * 60 + 820));
    });
    return () => timers.forEach(clearTimeout);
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
            { transform: ['none', `translateY(-50px) scale(1.15) rotate(${(i % 2 ? 1 : -1) * 6}deg)`], opacity: [1, 0] },
            { duration: 480, delay: i * 25, easing: 'ease-in', fill: 'forwards' },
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
  const hits = all.filter((a) => a.card.rarity === 'rare' || a.card.rarity === 'mythic').length;

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="overlay ripstage"
      role="dialog"
      aria-modal
      aria-label={`Opening ${pack.name}`}
      onClick={(e) => {
        if (!busy && !(e.target as Element).closest('.pcard, .slashpack, button, .sumgrid')) leave();
      }}
    >
      <div className="stage">
        {many && stage !== 'summary' && (
          <div className="packcount">
            <span className="kicker">
              Pack {idx + 1} / {packs.length}
            </span>
            {!busy && (stage !== 'cards' || idx + 1 < packs.length) && (
              <button className="ghost small" onClick={skip}>
                Skip to summary
              </button>
            )}
          </div>
        )}
        {(stage === 'arrive' || stage === 'ready' || stage === 'opening' || stage === 'rip') && (
          <>
            <div
              className={'slashpack' + (stage === 'opening' ? ' charging' : '') + (stage === 'rip' ? ' cut' : '')}
              key={idx}
              ref={box}
              onClick={rip}
              style={{ '--cl': `${CUT_L}%`, '--cr': `${CUT_R}%` } as React.CSSProperties}
            >
              <div className="halo" aria-hidden />
              <div className="piece a" ref={pieceA}>
                <PackWrapper pack={pack} />
              </div>
              <div className="piece b" ref={pieceB} aria-hidden>
                <PackWrapper pack={pack} />
              </div>
              <div className="slashline" aria-hidden>
                <i ref={line} />
              </div>
              <div className="slashflash" ref={flash} aria-hidden />
            </div>
            <div className="prompt" aria-live="polite">
              {stage === 'opening' || stage === 'rip' ? '' : 'Tap the pack to open it'}
            </div>
            <div className="hint" style={{ visibility: stage === 'ready' ? 'visible' : 'hidden' }}>
              {idx === 0 ? 'or tap outside to put it back' : 'or tap outside to stop here'}
            </div>
          </>
        )}
        {stage === 'skipping' && <div className="prompt">Opening the rest…</div>}
        {(stage === 'cards' || stage === 'leaving') && (
          <>
            <div className="spread" ref={spread}>
              {pulls.map((card, i) => (
                <div
                  className={'pcard ' + card.rarity}
                  data-rarity={card.rarity}
                  key={`${idx}-${card.name}-${i}`}
                  style={{ '--d': `${i * 60 + 780}ms` } as React.CSSProperties}
                >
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
              {idx + 1 < packs.length ? 'Tap outside the cards for the next pack' : 'Tap outside the cards to put them in your collection'}
            </div>
          </>
        )}
        {stage === 'summary' && (
          <div className="sumbox">
            <span className="kicker">Results</span>
            <h2>
              {new Set(all.map((a) => a.pack)).size > 1 ? `${packs.length} packs` : `${packs.length} × ${packs[0].name}`}
              <span className="side">
                {all.length} cards · {hits} rare{hits === 1 ? '' : 's'} or better
              </span>
            </h2>
            <div className="sumgrid">
              {sorted.map(({ card, pack: from }, i) => (
                <figure key={`${card.name}-${i}`} className={card.rarity === 'rare' || card.rarity === 'mythic' ? 'hot ' + card.rarity : ''}>
                  <img src={card.img} alt={card.name} />
                  <figcaption>
                    <span className={'tag ' + card.rarity}>{capitalize(card.rarity)}</span>
                    <small>{from}</small>
                  </figcaption>
                </figure>
              ))}
            </div>
            <button className="big" onClick={onClose}>
              Done
            </button>
          </div>
        )}
        {msg && <div className="error">{msg}</div>}
      </div>
    </div>,
    document.body,
  );
}
