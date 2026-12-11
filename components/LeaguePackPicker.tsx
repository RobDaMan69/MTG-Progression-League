'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { Pack } from '@/lib/packs';
import { setLeaguePack } from '@/app/leagues/actions';
import PackWrapper from './PackWrapper';

/** The league creator ticks which packs from their collection players may open. */
export default function LeaguePackPicker({ leagueId, myPacks, chosen }: { leagueId: string; myPacks: Pack[]; chosen: string[] }) {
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

  if (!myPacks.length)
    return (
      <section>
        <p>
          You don’t have any packs yet. <Link href="/packs">Make some in your pack collection</Link>, then come back to choose them.
        </p>
      </section>
    );

  return (
    <section>
      <p>
        Tick the packs players in this league can open. {on.size} of {myPacks.length} chosen.{' '}
        <span className="muted" role="status">
          {msg}
        </span>
      </p>
      <div className="grid">
        {myPacks.map((p) => (
          <label key={p.id} className="packlink">
            <PackWrapper pack={p} />
            <span>
              <input type="checkbox" checked={on.has(p.id!)} onChange={(e) => toggle(p.id!, e.target.checked)} /> {p.name}
            </span>
            <span className="muted">
              {p.size} per pack · {p.cards.length} cards · <Link href={`/packs/${p.id}`}>edit</Link>
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}
