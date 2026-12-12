'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import { setLeaguePack } from '@/app/leagues/actions';
import PackWrapper from './PackWrapper';

/** The league creator ticks which packs, from their collection and the site's default packs, players may open. */
export default function LeaguePackPicker({
  leagueId,
  myPacks,
  defaultPacks = [],
  chosen,
  masterMode = false,
}: {
  leagueId: string;
  myPacks: Pack[];
  defaultPacks?: Pack[];
  chosen: string[];
  masterMode?: boolean;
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

  return (
    <>
      <section>
        <p>
          Tick the packs players in this league can open. {on.size} of {total} chosen.{' '}
          <span className="muted" role="status">
            {msg}
          </span>
        </p>
        {masterMode && (
          <p className="muted">
            This league starts each round with Master Packs. When it starts, it makes its own Master Pack: one copy of every
            card from the packs you tick here.
          </p>
        )}
        {defaultPacks.length > 0 && <h2>Your packs</h2>}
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
          <h2>Default packs</h2>
          <p className="muted">Ready-made packs, kept up to date by their designer until the league starts.</p>
          <div className="grid">{defaultPacks.map((p) => tile(p, false))}</div>
        </section>
      )}
    </>
  );
}
