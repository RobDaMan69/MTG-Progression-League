'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { burst, sounds } from '@/lib/fx';
import Avatar from './Avatar';

export interface ChampionData {
  winners: { id: string; name: string; avatar: string | null; wins: number; losses: number }[];
  /** The (first) winner's best pulls: mythics, then rares. */
  pulls: { name: string; img: string; rarity: string }[];
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The end of a league. The first time each player opens a finished league, the
 * screen darkens, a line of light slices across, and the champion rises out of
 * slowly turning rays: their picture, name and record, then their best pulls
 * fanning in, with a fanfare. `replay` shows a button that plays it again.
 */
export default function Champion({ leagueId, data, me, replay }: { leagueId: string; data: ChampionData; me: string; replay?: boolean }) {
  const [show, setShow] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const crest = useRef<HTMLDivElement>(null);
  const key = `champSeen:${leagueId}`;
  const mine = data.winners.some((w) => w.id === me);
  const shared = data.winners.length > 1;

  useEffect(() => {
    if (replay || !data.winners.length || localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    setShow(true);
  }, [key, replay, data.winners.length]);

  useEffect(() => {
    if (!show) return;
    const fx = sounds();
    fx.resume();
    fx.sweep();
    const at = (ms: number, f: () => void) => setTimeout(f, still() ? 0 : ms);
    const timers = [
      at(500, () => fx.fanfare()),
      at(1150, () => {
        if (still()) return;
        const r = crest.current?.getBoundingClientRect();
        if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 44);
      }),
    ];
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', esc);
    return () => {
      timers.forEach(clearTimeout);
      removeEventListener('keydown', esc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(
      () => {
        setShow(false);
        setLeaving(false);
      },
      still() ? 0 : 420,
    );
  };

  const button = replay ? (
    <button className="ghost big" onClick={() => setShow(true)}>
      Replay the finale
    </button>
  ) : null;
  if (!show || typeof document === 'undefined') return button;
  const name = data.winners.map((w) => w.name).join(' & ');

  return (
    <>
      {button}
      {createPortal(
        <div className={'overlay fxo champ' + (leaving ? ' out' : '')} role="dialog" aria-modal aria-label={`${name} won the league`} onClick={close}>
          <div className="sweep" aria-hidden />
          <div className="rays" aria-hidden />
          <div className="cstage">
            <div className="crest" ref={crest}>
              {data.winners.map((w) => (
                <span key={w.id} className="cav">
                  <Avatar art={w.avatar} name={w.name} size={shared ? 120 : 168} />
                </span>
              ))}
            </div>
            <span className="ckick">{mine ? (shared ? 'You share the win' : 'You won the league') : shared ? 'Champions' : 'League champion'}</span>
            <h2 className="cname">{name}</h2>
            {!shared && (
              <span className="crec">
                {data.winners[0].wins}
                <i>–</i>
                {data.winners[0].losses}
              </span>
            )}
            {data.pulls.length > 0 && (
              <div className="cpulls" aria-label="Best pulls">
                {data.pulls.map((c, i) => {
                  const mid = (data.pulls.length - 1) / 2;
                  return (
                    <span key={c.name} className="cfan" style={{ transform: `rotate(${(i - mid) * 7}deg) translateY(${Math.abs(i - mid) * 10}px)` }}>
                      <img src={c.img} alt={c.name} className={c.rarity} style={{ animationDelay: `${1.7 + i * 0.09}s` }} />
                    </span>
                  );
                })}
              </div>
            )}
            <span className="hint">Tap to continue</span>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
