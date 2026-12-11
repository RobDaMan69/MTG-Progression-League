'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Card } from '@/lib/packs';
import { confetti, sounds } from '@/lib/fx';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The crafting show: a hammer strikes the card three times (with sparks), the
 * card spins and "CRAFTED!" bursts out with confetti and a fanfare.
 * `craft()` does the real work on the server while the hammer swings.
 */
export default function CraftStage({
  card,
  craft,
  onClose,
}: {
  card: Card;
  craft: () => Promise<{ ok: boolean; error?: string }>;
  onClose: (crafted: boolean) => void;
}) {
  const [stage, setStage] = useState<'forging' | 'done' | 'failed'>('forging');
  const [error, setError] = useState('');
  const hammer = useRef<HTMLDivElement>(null);
  const forge = useRef<HTMLDivElement>(null);
  const cardEl = useRef<HTMLImageElement>(null);
  const banner = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const sfx = sounds();
    const quiet = still();
    (async () => {
      const result = craft();
      if (!quiet) {
        for (let hit = 0; hit < 3; hit++) {
          await hammer.current!.animate(
            [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-35deg)', offset: 0.55 }, { transform: 'rotate(28deg)' }],
            { duration: 420, easing: 'ease-in' },
          ).finished;
          sfx.clang();
          cardEl.current!.animate({ transform: ['scale(.94) translateY(6px)', 'none'] }, { duration: 180 });
          forge.current!.animate({ transform: ['translateX(-6px)', 'translateX(6px)', 'none'] }, { duration: 150 });
          sparks(forge.current!);
        }
      }
      const r = await result;
      if (!r.ok) {
        setError(r.error ?? 'Crafting didn’t work.');
        setStage('failed');
        return;
      }
      setStage('done');
      sfx.fanfare();
      if (!quiet) {
        hammer.current?.animate({ opacity: [1, 0], transform: ['rotate(28deg)', 'rotate(60deg) translate(80px,-60px)'] }, { duration: 300, fill: 'forwards' });
        cardEl.current!.animate(
          { transform: ['none', 'rotateY(720deg) scale(1.15)', 'scale(1)'] },
          { duration: 1100, easing: 'cubic-bezier(.3,.7,.3,1)' },
        );
        confetti();
      }
    })().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage === 'done' && banner.current && !still())
      banner.current.animate(
        { transform: ['scale(0) rotate(-12deg)', 'scale(1.3) rotate(4deg)', 'scale(1)'], opacity: [0, 1, 1] },
        { duration: 700, delay: 500, easing: 'ease-out', fill: 'backwards' },
      );
  }, [stage]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="overlay" role="dialog" aria-modal aria-label={`Crafting ${card.name}`} onClick={() => stage !== 'forging' && onClose(stage === 'done')}>
      <div className="stage">
        <div className="forge" ref={forge}>
          <img className="card" ref={cardEl} src={card.img} alt={card.name} />
          {stage === 'forging' && (
            <div className="hammer" ref={hammer} aria-hidden>
              🔨
            </div>
          )}
        </div>
        {stage === 'forging' && <div className="prompt">Crafting {card.name}…</div>}
        {stage === 'done' && (
          <>
            <div className="crafted" ref={banner}>
              CRAFTED!
            </div>
            <div>{card.name} is in your collection.</div>
            <div className="hint">Click anywhere to continue</div>
          </>
        )}
        {stage === 'failed' && (
          <>
            <div className="error">{error}</div>
            <div className="hint">Click anywhere to close</div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

function sparks(host: HTMLElement) {
  for (let i = 0; i < 12; i++) {
    const s = document.createElement('span');
    s.className = 'spark';
    s.style.left = '50%';
    s.style.top = '30%';
    host.appendChild(s);
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 90;
    s.animate(
      { transform: ['translate(0,0) scale(1)', `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(0)`], opacity: [1, 0] },
      { duration: 500 + Math.random() * 300, easing: 'ease-out' },
    ).finished.then(() => s.remove(), () => s.remove());
  }
}
