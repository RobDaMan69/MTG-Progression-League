'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RARITIES, type Card, type Pack } from '@/lib/packs';
import { capitalize } from '@/lib/cardSort';
import { openPack } from '@/app/leagues/actions';
import PackWrapper from './PackWrapper';
import ManaRow from './ManaRow';
import PackContents from './opening/PackContents';
import RipStage from './opening/RipStage';

interface MasterInfo {
  /** Master Packs per round. */
  count: number;
  /** Pack id -> the Master Pack cards that unlocked it. */
  unlocked: Record<string, string[]>;
  /** Everything pulled from Master Packs this round. */
  cards: Card[];
}

const rank = (c: Card) => RARITIES.indexOf(c.rarity);

/**
 * The round's pack opening. In Master Pack rounds it goes in three steps:
 * open the Master Packs (the only pack shown), look over what they gave and
 * which packs that unlocked, then open the rest, one at a time or several at once.
 */
export default function OpenPacks({
  leagueId,
  round,
  packs,
  opened,
  allowed,
  perType,
  maxPerType,
  master,
  bonus = 0,
  summaryClosed = false,
}: {
  leagueId: string;
  round: number;
  packs: Pack[];
  opened: number;
  allowed: number;
  perType: Record<string, number>;
  maxPerType: number | null;
  master?: MasterInfo;
  /** Extra packs this round (rewards), counted in `allowed`. */
  bonus?: number;
  /** From the summary cookie, read on the server. */
  summaryClosed?: boolean;
}) {
  const router = useRouter();
  const [viewing, setViewing] = useState<Pack | null>(null);
  const [queue, setQueue] = useState<Record<string, number>>({});
  const [run, setRun] = useState<{ packs: Pack[]; requests: string[]; from: DOMRect | null } | null>(null);
  // Whether the Master Pack summary was closed this round. A cookie, so the
  // server renders the right phase first and nothing jumps once the page loads.
  const summaryCookie = `msd_${leagueId.slice(0, 8)}_${round}`;
  const [summaryDone, setSummaryDoneState] = useState(summaryClosed);
  const setSummaryDone = (done: boolean) => {
    document.cookie = `${summaryCookie}=${done ? 1 : 0}; path=/; max-age=${60 * 60 * 24 * 60}; samesite=lax`;
    setSummaryDoneState(done);
  };

  const left = allowed - opened;
  const masterPack = master ? packs.find((p) => p.master) : undefined;
  const mastersDone = masterPack ? (perType[masterPack.id!] ?? 0) : 0;
  const mastersLeft = master ? Math.max(0, master.count - mastersDone) : 0;
  const phase = master && mastersLeft > 0 ? 'masters' : master && !summaryDone ? 'summary' : 'packs';
  const others = packs.filter((p) => !(master && p.master));
  const queued = Object.values(queue).reduce((n, q) => n + q, 0);

  /** How many more of this pack can be opened (or queued) now. */
  const room = (p: Pack) => {
    if (master && p.master) return mastersLeft;
    if (master && (mastersLeft > 0 || !master.unlocked[p.id!])) return 0;
    const free = left - queued + (queue[p.id!] ?? 0);
    const perTypeRoom = maxPerType == null ? Infinity : maxPerType - (perType[p.id!] ?? 0);
    return Math.max(0, Math.min(free, perTypeRoom));
  };
  const why = (p: Pack) => {
    if (master && !p.master && !master.unlocked[p.id!]) return 'Locked';
    if (maxPerType != null && (perType[p.id!] ?? 0) >= maxPerType) return 'Limit reached';
    return left <= 0 ? 'All opened' : null;
  };

  const start = (list: Pack[], el?: Element | null) => {
    if (!list.length) return;
    const box = el?.querySelector('.booster') ?? el;
    setRun({ packs: list, requests: list.map(() => crypto.randomUUID()), from: box?.getBoundingClientRect() ?? null });
  };
  const openQueue = () =>
    start(others.flatMap((p) => Array.from({ length: queue[p.id!] ?? 0 }, () => p)), document.querySelector('.openbar'));

  const tile = (p: Pack) => {
    const can = room(p);
    const reason = can > 0 ? null : why(p);
    const isMaster = !!(master && p.master);
    // Contents stay hidden for the Master Pack and for packs this round hasn't unlocked.
    const canView = !p.master && !(master && !master.unlocked[p.id!]);
    return (
      <div key={p.id} className={'tile' + (reason === 'Locked' ? ' locked' : '') + (p.master ? ' master' : '')} data-pack={p.id}>
        <div
          onClick={() => canView && setViewing(p)}
          title={canView ? `See what’s in ${p.name}` : undefined}
          role={canView ? 'button' : undefined}
        >
          <PackWrapper pack={p} />
        </div>
        {reason === 'Locked' && <span className="lock">Locked</span>}
        <strong>{p.name}</strong>
        {!p.master && <ManaRow colors={p.colors} />}
        <span className="muted">
          {p.size} card{p.size === 1 ? '' : 's'}
          {isMaster ? ` · ${mastersDone} of ${master!.count} opened` : ''}
          {master?.unlocked[p.id!] && !p.master ? ` · unlocked by ${master.unlocked[p.id!].join(', ')}` : ''}
          {canView && (
            <>
              {' · '}
              <button className="link" onClick={() => setViewing(p)}>
                see cards
              </button>
            </>
          )}
        </span>
        {reason ? (
          <button disabled>{reason}</button>
        ) : (
          <span>
            <button onClick={(e) => start([p], (e.currentTarget as Element).closest('.tile'))}>Open</button>{' '}
            {isMaster && can > 1 && (
              <button onClick={(e) => start(Array.from({ length: can }, () => p), (e.currentTarget as Element).closest('.tile'))}>
                Open all {can}
              </button>
            )}
          </span>
        )}
        {!isMaster && !reason && left > 1 && (
          <span className="stepper" aria-label={`Packs of ${p.name} to open together`}>
            <button
              className="step"
              disabled={!queue[p.id!]}
              onClick={() => setQueue((q) => ({ ...q, [p.id!]: Math.max(0, (q[p.id!] ?? 0) - 1) }))}
              aria-label={`One fewer ${p.name}`}
            >
              −
            </button>
            <span>{queue[p.id!] ?? 0}</span>
            <button
              className="step"
              disabled={(queue[p.id!] ?? 0) >= can}
              onClick={() => setQueue((q) => ({ ...q, [p.id!]: (q[p.id!] ?? 0) + 1 }))}
              aria-label={`One more ${p.name}`}
            >
              +
            </button>
          </span>
        )}
      </div>
    );
  };

  const unlocksOf = (name: string) =>
    Object.entries(master?.unlocked ?? {})
      .filter(([, cards]) => cards.includes(name))
      .map(([id]) => packs.find((p) => p.id === id)?.name)
      .filter(Boolean) as string[];

  return (
    <>
      <section>
        <div className="openhead">
          <div className="openstat">
            <div>
              <span className="kicker" style={{ marginLeft: 0 }}>
                {phase === 'masters' ? 'Master Packs first' : phase === 'summary' ? 'Master Pack pulls' : `Round ${round}`}
              </span>
              <div className="big">
                {left}
                <small>
                  of {allowed} pack{allowed === 1 ? '' : 's'} left
                  {bonus > 0 && <span className="bonusnote"> · incl. +{bonus} bonus</span>}
                </small>
              </div>
            </div>
            <div className="pips" aria-hidden>
              {Array.from({ length: allowed }, (_, i) => (
                <i key={i} className={(master && i < master.count ? 'm' : '') + (i >= allowed - bonus ? ' b' : '') + (i < opened ? ' done' : '')} />
              ))}
            </div>
            {maxPerType != null && <span className="muted">At most {maxPerType} of each</span>}
          </div>
          {phase === 'summary' && master && <button onClick={() => setSummaryDone(true)}>Continue</button>}
        </div>

        {phase === 'masters' && masterPack && (
          <>
            <p className="shelf-note">Every rare or mythic you pull unlocks the packs that card is in, for the rest of this round.</p>
            <div className="shelf mastershelf">{tile(masterPack)}</div>
          </>
        )}

        {phase === 'summary' && master && (
          <div className="summary">
            <div>
              <h2 style={{ marginTop: 0 }}>Pulls</h2>
              <div className="grid">
                {[...master.cards]
                  .sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name))
                  .map((c, i) => {
                    const unlocks = c.rarity === 'rare' || c.rarity === 'mythic' ? unlocksOf(c.name) : [];
                    return (
                      <div key={c.name + i} className={unlocks.length ? 'hot' : ''}>
                        <img src={c.img} alt={c.name} loading="lazy" />
                        <div className={'tag ' + c.rarity}>{capitalize(c.rarity)}</div>
                        {unlocks.length > 0 && <div className="muted">Unlocks {unlocks.join(', ')}</div>}
                      </div>
                    );
                  })}
              </div>
            </div>
            <aside>
              <div className="unlockpanel">
              <h2 style={{ marginTop: 0 }}>
                Unlocked<span className="side">{Object.keys(master.unlocked).length}</span>
              </h2>
              <ul className="plain">
                {others
                  .filter((p) => master.unlocked[p.id!])
                  .map((p) => (
                    <li key={p.id}>
                      <div className="mini">
                        <PackWrapper pack={p} />
                      </div>
                      <span>
                        <strong>{p.name}</strong>
                        <br />
                        <span className="muted">by {master.unlocked[p.id!].join(', ')}</span>
                        <br />
                        <button className="link" onClick={() => setViewing(p)}>
                          see cards
                        </button>
                      </span>
                    </li>
                  ))}
              </ul>
              {!Object.keys(master.unlocked).length && <p>None this time.</p>}
              </div>
            </aside>
          </div>
        )}

        {phase === 'packs' && (
          <>
            {master && (
              <p className="shelf-note">
                Open unlocked packs one at a time, or pick how many of each with + and open them together.{' '}
                <button className="link" onClick={() => setSummaryDone(false)}>
                  Master Pack pulls
                </button>
              </p>
            )}
            {left <= 0 && (
              <p>
                See everything you pulled in your <Link href={`/leagues/${leagueId}/collection`}>collection</Link>.
              </p>
            )}
            <div className="shelf">{others.map(tile)}</div>
            {queued > 0 && (
              <div className="openbar">
                <span>
                  {queued} pack{queued === 1 ? '' : 's'} chosen
                </span>
                <button onClick={openQueue}>
                  Open {queued} pack{queued === 1 ? '' : 's'}
                </button>
                <button className="link" onClick={() => setQueue({})}>
                  Clear
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {viewing && <PackContents pack={viewing} onClose={() => setViewing(null)} />}
      {run && (
        <RipStage
          packs={run.packs}
          from={run.from}
          // Master Packs get the page's own summary (with unlocks) afterwards.
          summary={!(master && run.packs[0].master)}
          open={async (i) => {
            const r = await openPack(leagueId, run.packs[i].id!, run.requests[i]);
            return r.ok ? { cards: r.cards } : { error: r.error };
          }}
          onClose={() => {
            setRun(null);
            setQueue({});
            router.refresh();
          }}
        />
      )}
    </>
  );
}
