'use client';
import { useEffect, useRef, useState } from 'react';
import type { FeaturedArt } from '@/lib/prefs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The home screen's featured card art. A new card is picked from `pool` every
 * time the page is shown (unless the player fixed one on Customize). Shown at
 * about its real size so it stays sharp, with the edges faded away so the
 * subject stands out, a coloured glow, light streaks, sparks and a gentle tilt
 * that follows the mouse.
 */
export default function HomeArt({ pool, fixed }: { pool: FeaturedArt[]; fixed: FeaturedArt | null }) {
  const [art, setArt] = useState<FeaturedArt | null>(fixed);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (fixed || !pool.length) return;
    let pick = pool[Math.floor(Math.random() * pool.length)];
    const last = sessionStorage.getItem('homeArt');
    if (pool.length > 1 && pick.art === last) pick = pool[(pool.indexOf(pick) + 1) % pool.length];
    sessionStorage.setItem('homeArt', pick.art);
    setArt(pick);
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

  if (!art) return null;
  return (
    <>
      <div className={'heroart' + (ready ? ' in' : '')} ref={box} aria-hidden>
        <div className="streaks" />
        <div className="aura" style={{ backgroundImage: `url("${art.art}")` }} />
        <div className="float">
          <div className="tilt">
            <img key={art.art} src={art.art} alt="" onLoad={() => setReady(true)} />
            <div className="shine" />
          </div>
        </div>
        <div className="sparks">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${5 + (i % 5)}s` }} />
          ))}
        </div>
      </div>
      <span className="artcredit">
        {art.name} · Art by {art.artist}, © Wizards of the Coast
      </span>
    </>
  );
}
