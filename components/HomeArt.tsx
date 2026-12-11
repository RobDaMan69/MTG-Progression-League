'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { FeaturedArt } from '@/lib/prefs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EVERY = 15000;

/**
 * The home screen's featured card art. Deals cards from `pool` like a
 * shuffled deck (every card once before any repeats, carrying on between
 * visits) and crossfades to the next every 15 seconds, unless the player fixed one card on Customize. Shown near its real
 * size so it stays sharp, edges faded to the subject, with a glow, light
 * streaks, sparks and a tilt that follows the mouse.
 */
export default function HomeArt({
  fixed,
  legal,
}: {
  fixed: FeaturedArt | null;
  /** The fan-content notice; shares the bottom bar with the art credit so they never overlap. */
  legal: React.ReactNode;
}) {
  // Two layers: the one showing and the one fading in.
  // Lives in the root layout, so it stays mounted (same card, no restart) as you move between pages.
  const home = usePathname() === '/';
  const [pool, setPool] = useState<FeaturedArt[]>([]);
  useEffect(() => {
    if (fixed) return;
    const ctrl = new AbortController();
    fetch('/api/home-art', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: FeaturedArt[]) => setPool(Array.isArray(list) ? list : []))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [fixed]);
  const [layers, setLayers] = useState<(FeaturedArt | null)[]>([fixed, null]);
  const [front, setFront] = useState(0);
  const frontRef = useRef(0);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(fixed?.art ?? null);
  const dealt = useRef<FeaturedArt[] | null>(null);

  // Goes through the whole pool like a shuffled deck: every card once before
  // any repeats. The deck and its position are kept in the browser between visits.
  const pick = (): FeaturedArt => {
    const byArt = new Map(pool.map((a) => [a.art, a]));
    let h = 0;
    for (const u of [...byArt.keys()].sort().join('|')) h = (h * 31 + u.charCodeAt(0)) | 0;
    const sig = `${byArt.size}:${h}`;
    let deck: { sig: string; order: string[]; i: number } | null = null;
    try {
      deck = JSON.parse(localStorage.getItem('homeArtDeck') ?? 'null');
    } catch {}
    if (!deck || deck.sig !== sig || !Array.isArray(deck.order) || typeof deck.i !== 'number') deck = { sig, order: [], i: 0 };
    if (deck.i >= deck.order.length) {
      const last = shown.current ?? deck.order[deck.order.length - 1];
      const order = [...byArt.keys()];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      // Don't start a new shuffle on the card shown last.
      if (order.length > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
      deck = { sig, order, i: 0 };
    }
    const next = byArt.get(deck.order[deck.i]) ?? pool[0];
    deck.i++;
    try {
      localStorage.setItem('homeArtDeck', JSON.stringify(deck));
    } catch {}
    return next;
  };

  // First card: the next one in the deck, so each visit carries on where the last left off.
  useEffect(() => {
    if (fixed || !pool.length) return;
    // Draw once per pool (React may run this twice in development).
    if (dealt.current === pool) return;
    dealt.current = pool;
    const first = pick();
    shown.current = first.art;
    setLayers([first, null]);
    frontRef.current = 0;
    setFront(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, fixed]);

  // Every 15 seconds: load the next card in the hidden layer, then crossfade.
  useEffect(() => {
    if (fixed || pool.length < 2) return;
    const t = setInterval(() => {
      // Hidden or paused (components/Ambient): keep the current card, decode nothing.
      if (document.hidden || document.documentElement.hasAttribute('data-idle')) return;
      const next = pick();
      const img = new Image();
      img.src = next.art;
      // Wait until the image is fully decoded, put it in the hidden layer,
      // let that paint at opacity 0, then flip so the CSS transition fades it in.
      img
        .decode()
        .catch(() => undefined)
        .then(() => {
          const back = 1 - frontRef.current;
          shown.current = next.art;
          setLayers((l) => {
            const copy = [...l];
            copy[back] = next;
            return copy;
          });
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              frontRef.current = back;
              setFront(back);
            }),
          );
        });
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
  const empty = !layers[0] && !layers[1];
  const credit = current && (
    <span className="artcredit" key={current.art}>
      {current.name} · {current.artist ? `Art by ${current.artist}, ` : 'Art '}© Wizards of the Coast
    </span>
  );
  return (
    <>
      <div className={'mdslash' + (home ? '' : ' away')} aria-hidden>
        <div className="veil" />
      </div>
      {!empty && (
      <div className={'heroart' + (ready ? ' in' : '') + (home ? '' : ' away')} ref={box} aria-hidden>
        <div className="streaks" />
        {/* Both layers always exist, so a card fades in instead of appearing at full opacity. */}
        {layers.map((a, i) => (
          <div key={i} className={'layer' + (i === front ? ' on' : '')}>
            {a && (
              <>
                <div className="aura" style={{ backgroundImage: `url("${a.art}")` }} />
                <div className="float">
                  <div className="tilt">
                    <img src={a.art} alt="" decoding="sync" onLoad={() => setReady(true)} />
                    <div className="shine" />
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
        <div className="sparks">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${5 + (i % 5)}s` }} />
          ))}
        </div>
      </div>
      )}
      {home ? (
        <footer className="mdfoot">
          <span className="credit">{credit}</span>
          <span className="legal">{legal}</span>
        </footer>
      ) : (
        current && <span className="credit corner">{credit}</span>
      )}
    </>
  );
}
