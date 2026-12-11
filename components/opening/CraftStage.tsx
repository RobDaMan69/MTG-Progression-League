'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Card } from '@/lib/packs';
import { burst, sounds } from '@/lib/fx';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SCAN = 2200;

/**
 * The crafting show, a holographic "fabrication": the card starts as a tinted
 * wireframe ghost inside targeting brackets, a glowing scan line sweeps down
 * and materialises it, then a flash, a shockwave ring, streaks of light and
 * the "CRAFTED" title. `craft()` does the real work on the server meanwhile.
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
  const [pct, setPct] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const sfx = sounds();
    sfx.resume();
    const quiet = still();
    (async () => {
      const result = craft();
      if (!quiet) {
        sfx.scan(SCAN / 1000);
        const t0 = performance.now();
        const tick = () => {
          const p = Math.min(1, (performance.now() - t0) / SCAN);
          setPct(Math.round(p * 100));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        await new Promise((r) => setTimeout(r, SCAN));
      }
      const r = await result;
      if (!r.ok) {
        setError(r.error ?? 'Crafting didn’t work.');
        setStage('failed');
        return;
      }
      setPct(100);
      setStage('done');
      sfx.chime();
      if (!quiet && frame.current) {
        const b = frame.current.getBoundingClientRect();
        burst(b.left + b.width / 2, b.top + b.height / 2);
      }
    })().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="overlay fxo" role="dialog" aria-modal aria-label={`Crafting ${card.name}`} onClick={() => stage !== 'forging' && onClose(stage === 'done')}>
      <div className={'stage fab ' + stage}>
        <div className="fabframe" ref={frame}>
          <span className="corner tl" />
          <span className="corner tr" />
          <span className="corner bl" />
          <span className="corner brc" />
          <div className="ghost">
            <img src={card.img} alt="" />
          </div>
          <img className="real" src={card.img} alt={card.name} />
          <div className="grid" aria-hidden />
          <div className="scanline" aria-hidden />
          <div className="ring" aria-hidden />
          <div className="flash" aria-hidden />
        </div>
        {stage === 'forging' && (
          <div className="fabstatus" aria-live="polite">
            <span className="dot" /> Crafting <strong>{card.name}</strong>
            <span className="pct">{String(pct).padStart(3, '0')}%</span>
          </div>
        )}
        {stage === 'done' && (
          <div className="fxtitle">
            <span className="kick">Craft complete</span>
            <strong>Crafted</strong>
            <span className="sub">{card.name} is in your collection.</span>
            <span className="hint">Click anywhere to continue</span>
          </div>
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
