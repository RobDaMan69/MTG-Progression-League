'use client';
import { useEffect } from 'react';

const IDLE_MS = 3 * 60 * 1000;
// The drift moves 1 to 4 pixels a second, so 4 steps a second still look smooth.
const FPS = 4;

const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2; // ease-in-out
/** 0→1→0… over `period` seconds, eased: like a CSS `alternate` animation. */
const swing = (s: number, period: number) => {
  const k = (s / period) % 2;
  return ease(k < 1 ? k : 2 - k);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The background's slow drift (nebula and stars), and when to stop it.
 *
 * The drift moves less than a pixel per step, so it's stepped 4 times a
 * second from here instead of by CSS animations: each step makes the browser
 * redraw the whole screen, so on older laptops every step saved counts.
 * Lite mode (`data-lite` on <html>, components/LiteToggle) stops it.
 *
 * Everything ambient pauses (`data-idle` on <html>, see globals.css) while the
 * window isn't focused, the tab is hidden, or nobody has touched the page for a
 * few minutes, so the site costs next to nothing when left open beside a game.
 */
export default function Ambient() {
  useEffect(() => {
    const root = document.documentElement;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const q = (s: string) => document.querySelector<HTMLElement>(s);
    const [n1, n2, far, near] = ['.nebula.one', '.nebula.two', '.stars.far', '.stars.near'].map(q);

    // Seconds of drift so far: only counts while running, so it resumes where it stopped.
    let elapsed = 0;
    let since = performance.now();
    let ticker: ReturnType<typeof setInterval> | undefined;
    const still = () => reduce.matches || root.dataset.motion === 'off' || root.dataset.lite === 'on';
    const draw = () => {
      const now = performance.now();
      elapsed += (now - since) / 1000;
      since = now;
      if (still()) return;
      const s = elapsed;
      const a = swing(s, 90), b = swing(s, 120);
      if (n1) n1.style.transform = `translate(${mix(-4, 5, a)}%,${mix(-3, 4, a)}%) rotate(${mix(0, 12, a)}deg) scale(${mix(1, 1.12, a)})`;
      if (n2) n2.style.transform = `translate(${mix(4, -5, b)}%,${mix(3, -4, b)}%) rotate(${mix(0, -10, b)}deg) scale(${mix(1.08, 1, b)})`;
      const f = (s / 240) % 1, n = (s / 160) % 1;
      if (far) far.style.transform = `translate(${(-260 * f).toFixed(2)}px,${(-200 * f).toFixed(2)}px)`;
      if (near) {
        near.style.transform = `translate(${(-480 * (1 - n)).toFixed(2)}px,${(-320 * (1 - n)).toFixed(2)}px)`;
        near.style.opacity = mix(0.55, 1, swing(s, 6)).toFixed(3);
      }
    };
    const run = () => {
      if (ticker) return;
      since = performance.now();
      draw();
      ticker = setInterval(draw, 1000 / FPS);
    };
    const stop = () => {
      clearInterval(ticker);
      ticker = undefined;
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    const idle = () => {
      root.setAttribute('data-idle', '');
      stop();
    };
    const wake = () => {
      const now = Date.now();
      // Pointer moves fire constantly; re-arm at most once a second.
      if (now - last < 1000 && !root.hasAttribute('data-idle')) return;
      last = now;
      root.removeAttribute('data-idle');
      clearTimeout(timer);
      timer = setTimeout(idle, IDLE_MS);
      run();
    };
    const visibility = () => (document.hidden ? idle() : wake());
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((e) => addEventListener(e, wake, { passive: true }));
    addEventListener('focus', wake);
    addEventListener('blur', idle);
    document.addEventListener('visibilitychange', visibility);
    if (document.hasFocus()) wake();
    else {
      draw();
      idle();
    }
    return () => {
      stop();
      clearTimeout(timer);
      events.forEach((e) => removeEventListener(e, wake));
      removeEventListener('focus', wake);
      removeEventListener('blur', idle);
      document.removeEventListener('visibilitychange', visibility);
      root.removeAttribute('data-idle');
    };
  }, []);
  return null;
}
