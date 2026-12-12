'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Pack } from '@/lib/packs';
import { deleteCase, renameCase, setCasePacks } from '@/app/packs/actions';
import PackWrapper from './PackWrapper';

/** Name a case and tick which packs (yours and the default packs) go in it. */
export default function CaseEditor({
  id,
  name: initialName,
  packIds,
  myPacks,
  defaultPacks,
}: {
  id: string;
  name: string;
  packIds: string[];
  myPacks: Pack[];
  defaultPacks: Pack[];
}) {
  const [name, setName] = useState(initialName);
  const [saved, setSaved] = useState(initialName);
  const [on, setOn] = useState(new Set(packIds));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const change = async (ids: string[], value: boolean) => {
    const before = new Set(on);
    setOn((s) => {
      const n = new Set(s);
      for (const x of ids) value ? n.add(x) : n.delete(x);
      return n;
    });
    const r = await setCasePacks(id, ids, value);
    if (!r.ok) {
      setOn(before);
      setMsg(r.error);
    } else setMsg('Saved.');
  };

  const rename = async () => {
    const clean = name.trim();
    if (!clean || clean === saved) return setName(saved);
    const r = await renameCase(id, clean);
    if (r.ok) {
      setSaved(clean);
      setMsg('Saved.');
    } else setMsg(r.error);
  };

  const section = (title: string, packs: Pack[], mine: boolean) => {
    if (!packs.length) return null;
    const ids = packs.map((p) => p.id!);
    const all = ids.every((x) => on.has(x));
    return (
      <section>
        <div className="pick-head">
          <h2>{title}</h2>
          <button className="small" onClick={() => change(ids, !all)}>
            {all ? 'Clear all' : 'Select all'}
          </button>
        </div>
        <div className="grid">
          {packs.map((p) => (
            <label key={p.id} className={'packlink' + (on.has(p.id!) ? '' : ' unpicked')}>
              <PackWrapper pack={p} />
              <span>
                <input type="checkbox" checked={on.has(p.id!)} onChange={(e) => change([p.id!], e.target.checked)} /> {p.name}
              </span>
              <span className="muted">
                {p.count ?? p.cards.length} cards · <Link href={`/packs/${p.id}`}>{mine ? 'edit' : 'see cards'}</Link>
              </span>
            </label>
          ))}
        </div>
      </section>
    );
  };

  return (
    <>
      <section>
        <div className="pick-head">
          <label className="pe-field case-name">
            <span>Case name</span>
            <input
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              onBlur={rename}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          </label>
          <button
            className="small"
            disabled={busy}
            onClick={async () => {
              if (!confirm(`Delete the case “${saved}”? Its packs stay in your collection.`)) return;
              setBusy(true);
              const r = await deleteCase(id);
              if (r.ok) router.push('/packs');
              else {
                setMsg(r.error);
                setBusy(false);
              }
            }}
          >
            Delete case
          </button>
        </div>
        <p>
          Tick the packs that go in this case. {on.size} pack{on.size === 1 ? '' : 's'} in it. When you choose packs for a
          league, picking this case ticks all of them.{' '}
          <span className="muted" role="status">
            {msg}
          </span>
        </p>
      </section>
      {section('Your packs', myPacks, true)}
      {section('Default packs', defaultPacks, false)}
    </>
  );
}
