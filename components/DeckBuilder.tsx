'use client';
import { ask } from '@/lib/ask';
import { useEffect, useMemo, useState } from 'react';
import type { CollectionCard } from '@/lib/collection';
import { BASICS, GROUPS, deckProblems, deckSize, deckText, groupOf, isBasic, type DeckList } from '@/lib/deck';
import { lockMyDeck, saveDeck } from '@/app/leagues/actions';
import CollectionView from './CollectionView';

interface Info {
  name: string;
  img: string;
  type_line: string;
  cmc: number;
}

/** The deck list, grouped by type. Editable when `change` is given. */
export function DeckListView({
  deck,
  info,
  change,
  max,
}: {
  deck: DeckList;
  info: Record<string, Info>;
  change?: (name: string, delta: number) => void;
  max?: (name: string) => number;
}) {
  const names = Object.keys(deck).filter((n) => deck[n] > 0);
  return (
    <div className="decklist">
      {GROUPS.map((g) => {
        const list = names
          .filter((n) => groupOf(info[n]?.type_line ?? '') === g)
          .sort((a, b) => (info[a]?.cmc ?? 0) - (info[b]?.cmc ?? 0) || a.localeCompare(b));
        if (!list.length) return null;
        return (
          <div key={g}>
            <h3>
              {g}
              <span>{list.reduce((n, x) => n + deck[x], 0)}</span>
            </h3>
            <ul>
              {list.map((n) => (
                <li key={n} title={n}>
                  <span className="n">{deck[n]}</span>
                  <span className="name">{n}</span>
                  {change && (
                    <>
                      <button className="step" aria-label={`One fewer ${n}`} onClick={() => change(n, -1)}>
                        −
                      </button>
                      <button
                        className="step"
                        aria-label={`One more ${n}`}
                        disabled={max ? deck[n] >= max(n) : false}
                        onClick={() => change(n, 1)}
                      >
                        +
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {!names.length && <p className="muted">No cards yet.</p>}
    </div>
  );
}

export default function DeckBuilder({
  leagueId,
  round,
  collection,
  basics,
  initial,
  startedFrom,
  submitted,
  rules,
  unopened,
  craftsLeft = 0,
}: {
  leagueId: string;
  round: number;
  collection: CollectionCard[];
  basics: Info[];
  initial: DeckList;
  /** Round of the earlier deck this one starts from, if it isn't saved for this round yet. */
  startedFrom: number | null;
  submitted: boolean;
  rules: { minDeckSize: number; freeBasics: boolean };
  /** Packs this player hasn't opened yet this round. */
  unopened: number;
  /** Crafts this player hasn't used yet this round (they go when the deck is locked). */
  craftsLeft?: number;
}) {
  const [deck, setDeck] = useState<DeckList>(initial);
  const [saved, setSaved] = useState(submitted && startedFrom == null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const owned = useMemo(() => Object.fromEntries(collection.map((c) => [c.name, c.count])), [collection]);
  const info = useMemo(
    () => Object.fromEntries([...basics, ...collection].map((c) => [c.name, c])) as Record<string, Info>,
    [basics, collection],
  );
  const max = (n: string) => (rules.freeBasics && isBasic(n) ? 1000 : owned[n] ?? 0);
  const problems = deckProblems(deck, owned, rules);
  const size = deckSize(deck);

  const change = (name: string, delta: number) => {
    setDeck((d) => {
      const q = Math.max(0, Math.min(max(name), (d[name] ?? 0) + delta));
      const next = { ...d, [name]: q };
      if (!q) delete next[name];
      return next;
    });
    setSaved(false);
    setMsg('');
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!saved) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [saved]);

  const save = async () => {
    setBusy(true);
    const r = await saveDeck(
      leagueId,
      Object.entries(deck).map(([name, qty]) => ({ name, qty })),
    );
    setBusy(false);
    setMsg(r.ok ? 'Deck saved. Lock it when you’re ready.' : r.error);
    if (r.ok) setSaved(true);
  };

  const lock = async () => {
    const warn = [
      unopened
        ? `You still have ${unopened} unopened pack${unopened === 1 ? '' : 's'}. You can open them until everyone has locked, but those cards can’t go in this round’s deck.`
        : '',
      craftsLeft
        ? `You still have ${craftsLeft} craft${craftsLeft === 1 ? '' : 's'} to use. Locking your deck gives ${craftsLeft === 1 ? 'it' : 'them'} up.`
        : '',
    ].filter(Boolean);
    const yes = await ask({
      title: 'Lock your deck?',
      body: [...warn, 'You can’t change it afterwards this round.'].join(' '),
      ok: 'Lock deck',
      danger: warn.length > 0,
    });
    if (!yes) return;
    setBusy(true);
    const r = await lockMyDeck(leagueId);
    setBusy(false);
    if (!r.ok) setMsg(r.error);
  };

  const ready = size >= rules.minDeckSize;
  return (
    <div className="builder">
      <div>
        {rules.freeBasics && (
          <section className="basics">
            <h2>
              Basic lands<span className="side">Free</span>
            </h2>
            <div className="lands">
              {BASICS.map((b) => {
                const c = info[b];
                const n = deck[b] ?? 0;
                return (
                  <div key={b} className={'land' + (n ? ' on' : '')}>
                    {c && <img src={c.img} alt="" loading="lazy" />}
                    <span className="lname">{b}</span>
                    <span className="num">
                      <button type="button" className="raw" aria-label={`One fewer ${b}`} onClick={() => change(b, -1)} disabled={!n}>
                        −
                      </button>
                      <output aria-label={`${b} in deck`}>{n}</output>
                      <button type="button" className="raw" aria-label={`One more ${b}`} onClick={() => change(b, 1)}>
                        +
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        <CollectionView cards={collection} pick={(c) => change(c.name, 1)} used={deck} />
      </div>
      <aside>
        <section className="deckpanel">
          <h2>
            Deck<span className="side">Round {round}</span>
          </h2>
          {/* Always the same height, so the panel doesn't jump as cards go in and out. */}
          <div className="deckmeter" aria-live="polite">
            <div className="dcount">
              <b className={ready ? 'ok' : ''}>{size}</b>
              <span>/ {rules.minDeckSize}</span>
            </div>
            <div className="bar">
              <span className={ready ? 'full' : ''} style={{ width: `${Math.min(100, (size / rules.minDeckSize) * 100)}%` }} />
            </div>
          </div>
          <div className="dactions">
            <button onClick={save} disabled={busy || problems.length > 0 || saved}>
              {saved ? 'Saved' : 'Save'}
            </button>
            <button className="ghost" onClick={lock} disabled={busy || !saved} title={saved ? 'Lock this deck for the round' : 'Save your deck first'}>
              Lock
            </button>
            <button
              className="link"
              onClick={async () => {
                await navigator.clipboard.writeText(deckText(deck));
                setMsg('Copied. Paste it into Cockatrice or anywhere that takes "4 Card Name" lines.');
              }}
            >
              Copy list
            </button>
          </div>
          <p role="status" className={'dmsg' + (msg && !msg.startsWith('Deck') && !msg.startsWith('Copied') ? ' error' : '')}>
            {msg || (startedFrom != null ? `Your round ${startedFrom} deck. Save it to use it again.` : saved ? 'Saved. Lock it when you’re ready.' : '')}
          </p>
          {problems
            .filter((p) => !p.startsWith('Your deck has '))
            .map((p) => (
              <p key={p} className="error">
                {p}
              </p>
            ))}
          <DeckListView deck={deck} info={info} change={change} max={max} />
        </section>
      </aside>
    </div>
  );
}
