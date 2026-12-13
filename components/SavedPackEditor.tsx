'use client';
import { ask } from '@/lib/ask';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Pack, Rarity } from '@/lib/packs';
import { deletePackType, rarityIndex, savePackType, setRarityEverywhere } from '@/app/packs/actions';
import { findConflicts, usualRarity, type RarityIndex } from '@/lib/rarityCheck';
import RarityConflicts from './RarityConflicts';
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

  // Rarity check: this pack's cards against your other packs and the default packs.
  const [index, setIndex] = useState<RarityIndex | null>(null);
  const [fixing, setFixing] = useState<string | null>(null);
  const [checkMsg, setCheckMsg] = useState('');
  const loadIndex = useCallback(() => rarityIndex().then(setIndex, () => setIndex({ packs: [], cards: [] })), []);
  useEffect(() => {
    loadIndex();
  }, [loadIndex]);
  const self = index ? index.packs.findIndex((x) => x.id === initial.id) : -2;
  const conflicts = useMemo(() => {
    if (!index) return [];
    const rows = index.cards.filter((c) => c[2] !== self);
    for (const c of pack.cards) rows.push([c.name, c.rarity, -1]);
    return findConflicts(rows, new Set(pack.cards.map((c) => c.name)));
  }, [index, self, pack.cards]);
  const flags = useMemo(() => {
    const f: Record<string, string> = {};
    for (const c of conflicts) f[c.name] = `Another rarity in other packs: ${usualRarity(c.by, -1)}`;
    return f;
  }, [conflicts]);
  const setHere = (rarities: Record<string, Rarity>) =>
    update((p) => ({ ...p, cards: p.cards.map((c) => (rarities[c.name] ? { ...c, rarity: rarities[c.name] } : c)) }));
  const fix = async (name: string, rarity: Rarity) => {
    setFixing(name);
    setHere({ [name]: rarity });
    const r = await setRarityEverywhere(name, rarity, initial.id!);
    setCheckMsg(r.ok ? `${name} is ${rarity} here${r.changed ? ` and in ${r.changed} other pack${r.changed === 1 ? '' : 's'}` : ''}.` : 'Not changed: ' + r.error);
    await loadIndex();
    setFixing(null);
  };
  const matchOthers = () => {
    const to: Record<string, Rarity> = {};
    for (const c of conflicts) {
      const r = usualRarity(c.by, -1);
      if (r) to[c.name] = r;
    }
    setHere(to);
    setCheckMsg(`${Object.keys(to).length} card${Object.keys(to).length === 1 ? '' : 's'} now match the other packs.`);
  };
  const packName = (n: number) => (n === -1 ? 'this pack' : (index?.packs[n]?.name ?? 'a pack'));
  const canChange = (n: number) => n === -1 || !!index?.packs[n]?.mine;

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
      flags={flags}
      above={
        index && conflicts.length > 0 ? (
          <section className="rarecheck" aria-labelledby="rc-title">
            <div className="rc-head">
              <h3 id="rc-title">
                <span aria-hidden>⚠ </span>
                {conflicts.length} card{conflicts.length === 1 ? ' has' : 's have'} another rarity in other packs
              </h3>
              <button type="button" className="small" onClick={matchOthers}>
                Match the other packs
              </button>
            </div>
            <p className="muted">
              “Match the other packs” changes this pack only. A rarity button makes the card that rarity here and in all your packs.
            </p>
            <RarityConflicts conflicts={conflicts} packName={packName} canChange={canChange} onFix={fix} busy={fixing} />
            {checkMsg && (
              <p role="status" className="muted">
                {checkMsg}
              </p>
            )}
          </section>
        ) : null
      }
      top={
        <>
          <Link href="/packs">← Your packs</Link>
          <span className="muted" role="status">
            {state}
          </span>
          <span className={'rc-chip' + (conflicts.length ? ' bad' : '')} role="status">
            {!index ? 'Checking rarities…' : conflicts.length ? `⚠ ${conflicts.length} rarit${conflicts.length === 1 ? 'y differs' : 'ies differ'}` : `✓ Rarities match other packs`}
          </span>
          {index && !conflicts.length && checkMsg && <span className="muted">{checkMsg}</span>}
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
