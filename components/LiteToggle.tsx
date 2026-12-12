'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { LITE_COOKIE } from '@/lib/lite';

const OFFERED = 'liteOffered';

const setLite = (on: boolean) => {
  document.documentElement.dataset.lite = on ? 'on' : 'off';
  document.cookie = `${LITE_COOKIE}=${on ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
};

/**
 * Lite mode, for older or slower computers: turns off the effects that cost
 * the most to draw (the moving background, the art behind pages, glows, blurs
 * and gloss), on this device only. A button in the top bar, plus a one-time
 * offer when scrolling or moving around runs below about 30 frames a second.
 */
export default function LiteToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [offer, setOffer] = useState(false);

  useEffect(() => {
    if (on) return;
    try {
      if (localStorage.getItem(OFFERED)) return;
    } catch {
      return;
    }
    // Measure frames while the player is actually doing something (scrolling,
    // moving the pointer): that's when a slow computer shows it. An idle page
    // draws almost nothing, so it would always look fast.
    const gaps: number[] = [];
    let sampling = false,
      until = 0,
      last = 0,
      raf = 0;
    const tick = (t: number) => {
      if (last) gaps.push(t - last);
      last = t;
      if (gaps.length >= 120) {
        done();
        gaps.sort((x, y) => x - y);
        if (gaps[gaps.length >> 1] > 30) setOffer(true);
      } else if (t < until && !document.hidden) raf = requestAnimationFrame(tick);
      else sampling = false;
    };
    const busy = () => {
      until = performance.now() + 600;
      if (sampling) return;
      sampling = true;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const events = ['wheel', 'scroll', 'pointermove', 'touchmove'] as const;
    const done = () => events.forEach((e) => removeEventListener(e, busy));
    // Give the page a moment to settle (first paint, images) before counting.
    const start = setTimeout(() => events.forEach((e) => addEventListener(e, busy, { passive: true })), 2000);
    return () => {
      clearTimeout(start);
      cancelAnimationFrame(raf);
      done();
    };
    // Once per page load is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (next: boolean) => {
    setLite(next);
    setOn(next);
  };
  const answer = (yes: boolean) => {
    try {
      localStorage.setItem(OFFERED, '1');
    } catch {}
    setOffer(false);
    if (yes) toggle(true);
  };

  return (
    <>
      <button
        className="mdicon"
        aria-pressed={on}
        title={on ? 'Lite mode is on: effects off for speed. Click for the full look.' : 'Lite mode: turn off effects for speed'}
        onClick={() => toggle(!on)}
      >
        <Icon name="bolt" />
        {on ? 'Lite on' : 'Lite'}
      </button>
      {offer && (
        <div className="liteoffer" role="dialog" aria-label="Lite mode">
          <p>
            <b>Running slow?</b> Lite mode turns off the heavy effects on this computer.
          </p>
          <div>
            <button className="small" onClick={() => answer(true)}>
              Turn on
            </button>
            <button className="small ghost" onClick={() => answer(false)}>
              No thanks
            </button>
          </div>
        </div>
      )}
    </>
  );
}
