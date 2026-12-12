'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import { setLeaguePack, setLeaguePacks } from '@/app/leagues/actions';
import type { PackCase } from '@/lib/leagueData';
import PackWrapper from './PackWrapper';

/** The league creator ticks which packs, from their collection and the site's default packs, players may open. */
export default function LeaguePackPicker({
  leagueId,
  myPacks,
  defaultPacks = [],
  chosen,
  masterMode = false,
  cases = [],
}: {
  leagueId: string;
  myPacks: Pack[];
  defaultPacks?: Pack[];
  chosen: string[];
  masterMode?: boolean;
  cases?: PackCase[];
}) {
  const [on, setOn] = useState(new Set(chosen));
  const [msg, setMsg] = useState('');

  const toggle = async (id: string, value: boolean) => {
    setOn((s) => {
      const n = new Set(s);
      value ? n.add(id) : n.delete(id);
      return n;
    });
    const r = await setLeaguePack(leagueId, id, value);
    if (!r.ok) {
      setMsg(r.error);
      setOn((s) => {
        const n = new Set(s);
        value ? n.delete(id) : n.add(id);
        return n;
      });
    } else setMsg('Saved.');
  };

  /** Tick or untick many packs at once (Select all, a section, or a case). */
  const setMany = async (ids: string[], value: boolean) => {
    const before = new Set(on);
    setOn((s) => {
      const n = new Set(s);
      for (const x of ids) value ? n.add(x) : n.delete(x);
      return n;
    });
    const r = await setLeaguePacks(leagueId, ids, value);
    if (!r.ok) {
      setMsg(r.error);
      setOn(before);
    } else setMsg('Saved.');
  };
  const allIn = (ids: string[]) => ids.length > 0 && ids.every((x) => on.has(x));
  const selectAll = (ids: string[]) => (
    <button className="small" disabled={!ids.length} onClick={() => setMany(ids, !allIn(ids))}>
      {allIn(ids) ? 'Clear all' : 'Select all'}
    </button>
  );

  const tile = (p: Pack, mine: boolean) => (
    <label key={p.id} className="packlink">
      <PackWrapper pack={p} />
      <span>
        <input type="checkbox" checked={on.has(p.id!)} onChange={(e) => toggle(p.id!, e.target.checked)} /> {p.name}
      </span>
      <span className="muted">
        {p.size} per pack · {p.count ?? p.cards.length} cards · <Link href={`/packs/${p.id}`}>{mine ? 'edit' : 'see cards'}</Link>
      </span>
    </label>
  );
  const total = myPacks.length + defaultPacks.length;
  const available = new Set([...myPacks, ...defaultPacks].map((p) => p.id!));
  const myIds = myPacks.map((p) => p.id!);
  const defaultIds = defaultPacks.map((p) => p.id!);
  const usable = cases
    .map((c) => ({ ...c, packIds: c.packIds.filter((x) => available.has(x)) }))
    .filter((c) => c.packIds.length);

  return (
    <>
      <section>
        <div className="pick-head">
          <p>
            Tick the packs players in this league can open. {on.size} of {total} chosen.{' '}
            <span className="muted" role="status">
              {msg}
            </span>
          </p>
          <span className="pick-all">
            <button className="small" disabled={!total || allIn([...myIds, ...defaultIds])} onClick={() => setMany([...myIds, ...defaultIds], true)}>
              Select all
            </button>
            <button className="small" disabled={!on.size} onClick={() => setMany([...on], false)}>
              Clear all
            </button>
          </span>
        </div>
        {usable.length > 0 && (
          <div className="cases-pick">
            <span className="muted">Cases:</span>
            {usable.map((c) => (
              <button
                key={c.id}
                className={'small case-chip' + (allIn(c.packIds) ? ' on' : '')}
                aria-pressed={allIn(c.packIds)}
                title={allIn(c.packIds) ? `Untick the ${c.packIds.length} packs in ${c.name}` : `Tick the ${c.packIds.length} packs in ${c.name}`}
                onClick={() => setMany(c.packIds, !allIn(c.packIds))}
              >
                {c.name} · {c.packIds.length}
              </button>
            ))}
          </div>
        )}
        {masterMode && (
          <p className="muted">
            This league starts each round with Master Packs. When it starts, it makes its own Master Pack: one copy of every
            card from the packs you tick here.
          </p>
        )}
        {defaultPacks.length > 0 && (
          <div className="pick-head">
            <h2>Your packs</h2>
            {selectAll(myIds)}
          </div>
        )}
        {myPacks.length ? (
          <div className="grid">{myPacks.map((p) => tile(p, true))}</div>
        ) : (
          <p>
            You don’t have any packs yet. <Link href="/packs">Make some in your pack collection</Link>
            {defaultPacks.length ? ', or choose from the default packs below.' : ', then come back to choose them.'}
          </p>
        )}
      </section>
      {defaultPacks.length > 0 && (
        <section>
          <div className="pick-head">
            <h2>Default packs</h2>
            {selectAll(defaultIds)}
          </div>
          <p className="muted">Ready-made packs, kept up to date by their designer until the league starts.</p>
          <div className="grid">{defaultPacks.map((p) => tile(p, false))}</div>
        </section>
      )}
    </>
  );
}
