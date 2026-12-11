'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { leagueRound } from '@/app/leagues/actions';
import { burst, sounds } from '@/lib/fx';

export interface Rewards {
  /** Extra packs this round, and why ('unbeaten', 'catch_up'). */
  packs: number;
  reasons: string[];
  /** Crafts still to use this round. */
  crafts: number;
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Lives on every league page. The first time a player sees a new round (when
 * they come back, or while they're here: it checks every 20 seconds), a light
 * line slices across the screen and opens into a band announcing the round,
 * with a synth swell; then a pop-up lists any extra packs or crafts.
 */
export default function RoundAnnouncer({
  leagueId,
  round,
  state,
  active,
  rewards,
}: {
  leagueId: string;
  round: number;
  state: string;
  active: boolean;
  rewards: Rewards;
}) {
  const router = useRouter();
  const [show, setShow] = useState<'banner' | 'rewards' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const key = `roundSeen:${leagueId}`;
  const hasRewards = rewards.packs > 0 || rewards.crafts > 0;

  // Notice a new round (or a change of state) while the page is open.
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden) return;
      const now = await leagueRound(leagueId).catch(() => null);
      if (now && (now.round !== round || now.state !== state)) router.refresh();
    }, 20000);
    return () => clearInterval(t);
  }, [leagueId, round, state, router]);

  useEffect(() => {
    if (!active) return;
    const seen = Number(localStorage.getItem(key) ?? 0);
    if (seen >= round) return;
    localStorage.setItem(key, String(round));
    setShow('banner');
  }, [active, round, key]);

  useEffect(() => {
    if (show !== 'banner') return;
    const fx = sounds();
    fx.resume();
    fx.sweep();
    if (still()) {
      fx.arrive();
      return;
    }
    const a = setTimeout(() => fx.arrive(), 450);
    const b = setTimeout(() => burst(innerWidth / 2, innerHeight / 2, 36), 900);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [show]);

  if (!show || typeof document === 'undefined') return null;
  const next = () => {
    if (show !== 'banner') return setShow(null);
    if (leaving) return;
    setLeaving(true);
    setTimeout(
      () => {
        setLeaving(false);
        setShow(hasRewards ? 'rewards' : null);
      },
      still() ? 0 : 380,
    );
  };

  return createPortal(
    <div className="overlay fxo" role="dialog" aria-modal aria-label={`Round ${round}`} onClick={next}>
      {show === 'banner' ? (
        <div className={'rstart' + (leaving ? ' out' : '')}>
          <div className="sweep" aria-hidden />
          <div className="band">
            <div className="speed" aria-hidden>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} style={{ top: `${8 + i * 9}%`, animationDelay: `${(i * 0.37) % 1.6}s`, animationDuration: `${1.1 + (i % 4) * 0.35}s` }} />
              ))}
            </div>
            <span className="kick">League update · New round</span>
            <div className="rnum">
              <span className="label">Round</span>
              <span className="n">{String(round).padStart(2, '0')}</span>
            </div>
            <span className="sub">Your packs are ready. Open, build, lock in.</span>
          </div>
          <div className="hint">Click anywhere to continue</div>
        </div>
      ) : (
        <div className="modal rewards" onClick={(e) => e.stopPropagation()}>
          <h2>Your rewards for round {round}</h2>
          {rewards.packs > 0 && (
            <div className="reward">
              <span className="icon" aria-hidden>
                +{rewards.packs}
              </span>
              <span>
                <strong>
                  {rewards.packs} extra pack{rewards.packs === 1 ? '' : 's'}
                </strong>
                <br />
                <span className="muted">
                  {rewards.reasons.includes('unbeaten') && 'You won every match last round. '}
                  {rewards.reasons.includes('catch_up') && 'Catch-up packs, for being behind. '}
                  They’re added to what you can open this round.
                </span>
              </span>
            </div>
          )}
          {rewards.crafts > 0 && (
            <div className="reward">
              <span className="icon" aria-hidden>
                ◆
              </span>
              <span>
                <strong>
                  {rewards.crafts} craft{rewards.crafts === 1 ? '' : 's'}
                </strong>
                <br />
                <span className="muted">
                  Tough round! Once you’ve opened all your packs, pick any rare from one of them and it’s yours. Use it
                  before you lock your deck.
                </span>
              </span>
            </div>
          )}
          <p>
            <Link className="button" href={`/leagues/${leagueId}/open`} onClick={() => setShow(null)}>
              Go open packs
            </Link>{' '}
            <button className="secondary" onClick={() => setShow(null)}>
              Later
            </button>
          </p>
        </div>
      )}
    </div>,
    document.body,
  );
}
