'use client';
import { ask } from '@/lib/ask';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Pack } from '@/lib/packs';
import { deletePackType, savePackType } from '@/app/packs/actions';
import { downloadBackup } from '@/lib/download';
import PackEditor from './PackEditor';

/** Edit one of your saved packs. Changes save ~0.8 s after you stop editing. */
export default function SavedPackEditor({ initial }: { initial: Pack }) {
  const [pack, setPack] = useState(initial);
  const [state, setState] = useState('All changes saved.');
  const latest = useRef(pack);
  latest.current = pack;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  const router = useRouter();
  useEffect(() => router.prefetch('/packs'), [router]);

  const save = useCallback(() => {
    pending.current++;
    setState('Saving…');
    queue.current = queue.current.then(async () => {
      const r = await savePackType(initial.id!, latest.current);
      pending.current--;
      if (!r.ok) setState('Not saved: ' + r.error);
      else if (!pending.current && !timer.current) setState('All changes saved.');
    });
  }, [initial.id]);

  const update = (fn: (p: Pack) => Pack) => {
    setPack((p) => fn(p));
    setState('Unsaved changes…');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      save();
    }, 800);
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (timer.current || pending.current) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);

  const remove = async () => {
    if (!(await ask({ title: `Delete “${pack.name}”?`, body: 'It also leaves your cases, and leagues that haven’t started lose it.', ok: 'Delete', danger: true }))) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    const r = await deletePackType(initial.id!);
    if (r.ok) router.push('/packs');
    else setState('Not deleted: ' + r.error);
  };

  return (
    <PackEditor
      pack={pack}
      update={update}
      top={
        <>
          <Link href="/packs">← Your packs</Link>
          <span className="muted" role="status">
            {state}
          </span>
          <span className="pe-spacer" />
          <button className="small" onClick={() => downloadBackup([pack], (pack.name || 'pack') + '.json')}>
            Download
          </button>
          <button className="danger small" onClick={remove}>
            Delete pack
          </button>
        </>
      }
    />
  );
}
