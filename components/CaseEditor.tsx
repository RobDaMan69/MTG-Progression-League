'use client';
import { ask } from '@/lib/ask';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Pack } from '@/lib/packs';
import { deleteCase, renameCase, setCasePacks } from '@/app/packs/actions';
import PickTile from './PickTile';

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
        <div className="shelf-head">
          <h2>
            {title}
            <span className="side">
              {ids.filter((x) => on.has(x)).length} / {ids.length}
            </span>
          </h2>
          <button className="ghost small" onClick={() => change(ids, !all)}>
            {all ? 'Clear all' : 'Select all'}
          </button>
        </div>
        <div className="shelf pickgrid">
          {packs.map((p) => (
            <PickTile key={p.id} pack={p} on={on.has(p.id!)} mine={mine} onChange={(v) => change([p.id!], v)} />
          ))}
        </div>
      </section>
    );
  };

  return (
    <>
      <section>
        <div className="shelf-head">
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
            className="danger small"
            disabled={busy}
            onClick={async () => {
              if (!(await ask({ title: `Delete the case “${saved}”?`, body: 'The packs in it aren’t deleted.', ok: 'Delete', danger: true }))) return;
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
        <p className="shelf-note">
          <span className="countchip">
            <b>{on.size}</b> pack{on.size === 1 ? '' : 's'}
          </span>{' '}
          Tap packs to add or take them out.{' '}
          <span role="status">{msg}</span>
        </p>
      </section>
      {section('Your packs', myPacks, true)}
      {section('Default packs', defaultPacks, false)}
    </>
  );
}
