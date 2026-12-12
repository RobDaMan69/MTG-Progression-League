'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import { setLeaguePack, setLeaguePacks } from '@/app/leagues/actions';
import type { PackCase } from '@/lib/leagueData';
import PickTile from './PickTile';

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
    <button className="ghost small" disabled={!ids.length} onClick={() => setMany(ids, !allIn(ids))}>
      {allIn(ids) ? 'Clear all' : 'Select all'}
    </button>
  );
  const picked = (ids: string[]) => `${ids.filter((x) => on.has(x)).length} / ${ids.length}`;

  const tile = (p: Pack, mine: boolean) => <PickTile key={p.id} pack={p} on={on.has(p.id!)} mine={mine} onChange={(v) => toggle(p.id!, v)} />;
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
        <div className="shelf-head">
          <span className="countchip">
            <b>{on.size}</b> of {total} packs in the league
          </span>
          <span className="status muted" role="status">
            {msg}
          </span>
          <span className="pick-all">
            <button className="ghost small" disabled={!total || allIn([...myIds, ...defaultIds])} onClick={() => setMany([...myIds, ...defaultIds], true)}>
              Select all
            </button>
            <button className="ghost small" disabled={!on.size} onClick={() => setMany([...on], false)}>
              Clear all
            </button>
          </span>
        </div>
        {usable.length > 0 && (
          <div className="chips" style={{ marginTop: 14 }}>
            <span className="lbl">Cases</span>
            {usable.map((c) => (
              <button
                key={c.id}
                className="raw chip"
                aria-pressed={allIn(c.packIds)}
                title={allIn(c.packIds) ? `Take out the ${c.packIds.length} packs in ${c.name}` : `Add the ${c.packIds.length} packs in ${c.name}`}
                onClick={() => setMany(c.packIds, !allIn(c.packIds))}
              >
                {c.name}
                <span className="n">{c.packIds.length}</span>
              </button>
            ))}
          </div>
        )}
        {masterMode && (
          <p className="shelf-note" style={{ marginTop: 14, marginBottom: 0 }}>
            The league’s Master Pack is made from one of every card in the packs chosen here.
          </p>
        )}
      </section>
      <section>
        <div className="shelf-head">
          <h2>
            Your packs<span className="side">{picked(myIds)}</span>
          </h2>
          {selectAll(myIds)}
        </div>
        {myPacks.length ? (
          <div className="shelf pickgrid">{myPacks.map((p) => tile(p, true))}</div>
        ) : (
          <p>
            You don’t have any packs yet. <Link href="/packs">Make some</Link>
            {defaultPacks.length ? ', or choose from the default packs below.' : ', then come back to choose them.'}
          </p>
        )}
      </section>
      {defaultPacks.length > 0 && (
        <section>
          <div className="shelf-head">
            <h2>
              Default packs<span className="side">{picked(defaultIds)}</span>
            </h2>
            {selectAll(defaultIds)}
          </div>
          <div className="shelf pickgrid">{defaultPacks.map((p) => tile(p, false))}</div>
        </section>
      )}
    </>
  );
}
