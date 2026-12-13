'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { burst, sounds } from '@/lib/fx';

/**
 * Once a player has opened every pack of the round and still has crafts, a
 * pop-up tells them their craft is ready (once per round). It waits for the
 * pack opening to clear off the screen first.
 */
export default function CraftReady({ leagueId, round, crafts }: { leagueId: string; round: number; crafts: number }) {
  const [show, setShow] = useState(false);
  const key = `craftReady:${leagueId}`;

  useEffect(() => {
    if (Number(localStorage.getItem(key) ?? 0) >= round) return;
    // Wait until no other overlay (the pack opening, the round banner) is up.
    const t = setInterval(() => {
      if (document.querySelector('.overlay')) return;
      clearInterval(t);
      localStorage.setItem(key, String(round));
      setShow(true);
    }, 400);
    return () => clearInterval(t);
  }, [key, round]);

  useEffect(() => {
    if (!show) return;
    const fx = sounds();
    fx.resume();
    fx.arrive();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) burst(innerWidth / 2, innerHeight / 2, 28);
  }, [show]);

  if (!show) return null;
  const close = () => setShow(false);
  return createPortal(
    <div className="overlay fxo" onClick={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="rewardreveal" role="dialog" aria-modal aria-labelledby="craftready-title" onClick={(e) => e.stopPropagation()}>
        <span className="rrkick">All packs opened</span>
        <h2 id="craftready-title">Your craft{crafts === 1 ? ' is' : 's are'} ready</h2>
        <div className="rrtiles">
          <div className="rrtile craft">
            <span className="rrbig">◆ {crafts}</span>
            <span className="rrname">Craft{crafts === 1 ? '' : 's'}</span>
            <span className="rrwhy">Pick any rare from the packs you opened this round. Use {crafts === 1 ? 'it' : 'them'} before you lock your deck.</span>
          </div>
        </div>
        <div className="rrbtns">
          <button
            autoFocus
            onClick={() => {
              close();
              document.getElementById('craft')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            Craft now
          </button>
          <button className="secondary" onClick={close}>
            Later
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
