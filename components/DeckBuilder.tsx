'use client';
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
              {g} ({list.reduce((n, x) => n + deck[x], 0)})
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
    setMsg(r.ok ? 'Deck saved. You can keep changing it until you lock it.' : r.error);
    if (r.ok) setSaved(true);
  };

  const lock = async () => {
    const warn = unopened
      ? `You still have ${unopened} unopened pack${unopened === 1 ? '' : 's'}. You can still open them until everyone has locked, but those cards can’t go in this round’s deck. `
      : '';
    if (!confirm(warn + 'Lock your deck for this round? You can’t change it afterwards.')) return;
    setBusy(true);
    const r = await lockMyDeck(leagueId);
    setBusy(false);
    if (!r.ok) setMsg(r.error);
  };

  return (
    <div className="builder">
      <div>
        {rules.freeBasics && (
          <section>
            <strong>Basic lands</strong> <span className="muted">(free and unlimited)</span>
            <div className="grid basics">
              {BASICS.map((b) => {
                const c = info[b];
                return (
                  <div key={b} style={{ textAlign: 'center' }}>
                    {c && <img src={c.img} alt={b} loading="lazy" />}
                    <button className="step" aria-label={`One fewer ${b}`} onClick={() => change(b, -1)} disabled={!deck[b]}>
                      −
                    </button>{' '}
                    <strong>{deck[b] ?? 0}</strong>{' '}
                    <button className="step" aria-label={`One more ${b}`} onClick={() => change(b, 1)}>
                      +
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        <p className="muted">Click a card to add a copy. The number shows copies left / copies you own.</p>
        <CollectionView cards={collection} pick={(c) => change(c.name, 1)} used={deck} />
      </div>
      <aside>
        <section>
          <h2 style={{ marginTop: 0 }}>Round {round} deck</h2>
          {/* Always the same height, so the panel doesn't jump as cards go in and out. */}
          <div className="deckmeter" aria-live="polite">
            <div className="bar">
              <span className={size >= rules.minDeckSize ? 'full' : ''} style={{ width: `${Math.min(100, (size / rules.minDeckSize) * 100)}%` }} />
            </div>
            <span>
              <strong className={size >= rules.minDeckSize ? 'ok' : ''}>{size} cards</strong>
              <span className="muted">
                {size >= rules.minDeckSize ? `at least ${rules.minDeckSize}, no maximum` : `${rules.minDeckSize - size} more to reach ${rules.minDeckSize}`}
              </span>
            </span>
          </div>
          {startedFrom != null && (
            <p className="muted">Starting from your round {startedFrom} deck. Save it to use it this round.</p>
          )}
          <button onClick={save} disabled={busy || problems.length > 0 || saved}>
            {saved ? 'Saved' : 'Save deck'}
          </button>{' '}
          <button
            onClick={lock}
            disabled={busy || !saved}
            title={saved ? 'Lock this deck for the round' : 'Save your deck first'}
          >
            Lock my deck
          </button>{' '}
          <button
            className="link"
            onClick={async () => {
              await navigator.clipboard.writeText(deckText(deck));
              setMsg('Deck list copied. Paste it into Cockatrice or anywhere that takes "4 Card Name" lines.');
            }}
          >
            Copy deck list
          </button>
          <p role="status" className={msg && !msg.startsWith('Deck') ? 'error' : ''}>
            {msg}
          </p>
          {problems.filter((p) => !p.startsWith('Your deck has ')).map((p) => (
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
