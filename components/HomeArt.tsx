'use client';
import { useEffect, useRef, useState } from 'react';
import type { FeaturedArt } from '@/lib/prefs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EVERY = 15000;

/**
 * The home screen's featured card art. Starts on a random card from `pool`
 * (a new one each time the page is shown) and crossfades to another every 15
 * seconds, unless the player fixed one card on Customize. Shown near its real
 * size so it stays sharp, edges faded to the subject, with a glow, light
 * streaks, sparks and a tilt that follows the mouse.
 */
export default function HomeArt({ pool, fixed }: { pool: FeaturedArt[]; fixed: FeaturedArt | null }) {
  // Two layers: the one showing and the one fading in.
  const [layers, setLayers] = useState<(FeaturedArt | null)[]>([fixed, null]);
  const [front, setFront] = useState(0);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(fixed?.art ?? null);

  const pick = () => {
    const others = pool.filter((a) => a.art !== shown.current);
    return (others.length ? others : pool)[Math.floor(Math.random() * (others.length || pool.length))];
  };

  // First card: random, and not the one shown last time.
  useEffect(() => {
    if (fixed || !pool.length) return;
    const last = sessionStorage.getItem('homeArt');
    shown.current = last;
    const first = pick();
    shown.current = first.art;
    sessionStorage.setItem('homeArt', first.art);
    setLayers([first, null]);
    setFront(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, fixed]);

  // Every 15 seconds: load the next card in the hidden layer, then crossfade.
  useEffect(() => {
    if (fixed || pool.length < 2) return;
    const t = setInterval(() => {
      if (document.hidden) return;
      const next = pick();
      const img = new Image();
      img.onload = () => {
        shown.current = next.art;
        sessionStorage.setItem('homeArt', next.art);
        setFront((f) => {
          const back = 1 - f;
          setLayers((l) => {
            const copy = [...l];
            copy[back] = next;
            return copy;
          });
          return back;
        });
      };
      img.src = next.art;
    }, EVERY);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, fixed]);

  useEffect(() => {
    if (still()) return;
    const move = (e: PointerEvent) => {
      const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
      box.current?.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
      box.current?.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    };
    addEventListener('pointermove', move);
    return () => removeEventListener('pointermove', move);
  }, []);

  const current = layers[front];
  if (!layers[0] && !layers[1]) return null;
  return (
    <>
      <div className={'heroart' + (ready ? ' in' : '')} ref={box} aria-hidden>
        <div className="streaks" />
        {layers.map((a, i) =>
          a ? (
            <div key={i} className={'layer' + (i === front ? ' on' : '')}>
              <div className="aura" style={{ backgroundImage: `url("${a.art}")` }} />
              <div className="float">
                <div className="tilt">
                  <img src={a.art} alt="" onLoad={() => setReady(true)} />
                  <div className="shine" />
                </div>
              </div>
            </div>
          ) : null,
        )}
        <div className="sparks">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${5 + (i % 5)}s` }} />
          ))}
        </div>
      </div>
      {current && (
        <span className="artcredit" key={current.art}>
          {current.name} · Art by {current.artist}, © Wizards of the Coast
        </span>
      )}
    </>
  );
}
