"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MANA,
  MANA_NAMES,
  RARITIES,
  standardOdds,
  type Card,
  type Pack,
  type Rarity,
  type Upgrade,
} from "@/lib/packs";
import { rollPack } from "@/lib/roll";
import {
  SORTS,
  capitalize,
  moxfieldList,
  parseCardList,
  sortCards,
  type CardFacts,
  type SortKey,
} from "@/lib/cardSort";
import PackWrapper from "./PackWrapper";
import Opener from "./Opener";
import CardSearch from "./CardSearch";

/**
 * Edits one pack: name, size, cover art, odds, card list, and a test opener.
 * `update` applies a change to this pack; the parent decides where it's saved.
 * Remount (key) when switching to a different pack.
 */
export default function PackEditor({
  pack: p,
  update,
  top,
  above,
  flags,
}: {
  pack: Pack;
  update: (fn: (p: Pack) => Pack) => void;
  top?: React.ReactNode;
  /** Shown under the top bar (the saved editor's rarity check). */
  above?: React.ReactNode;
  /** Cards to mark, with why (rarity differs from other packs). */
  flags?: Record<string, string>;
}) {
  const [addAs, setAddAs] = useState<Rarity>("common");
  const [list, setList] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<SortKey>("added");
  const [desc, setDesc] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const facts = useCardFacts(p.cards);
  const shown = useMemo(
    () => sortCards(p.cards, sort, facts, desc),
    [p.cards, sort, facts, desc],
  );

  // The optional rare-or-mythic odds. Off (no upgrade object) when neither option is on.
  const up: Upgrade = p.odds.upgrade ?? { chance: 0, rare: 70, mythic: 30 };
  const setUp = (change: Partial<Upgrade>) =>
    update((x) => {
      const next: Upgrade = { ...(x.odds.upgrade ?? { chance: 0, rare: 70, mythic: 30 }), ...change };
      const odds = { ...x.odds };
      if (next.chance > 0 || next.rareSlots) odds.upgrade = next;
      else delete odds.upgrade;
      return { ...x, odds };
    });
  const upOn = up.chance > 0 || !!up.rareSlots;
  const average = useAverage(p);

  const setOdds = (r: Rarity, k: "g" | "w", v: string) =>
    update((x) => ({
      ...x,
      odds: {
        ...x.odds,
        [r]: { ...x.odds[r], [k]: Math.max(0, Number(v) || 0) },
      },
    }));

  const fileInput = useRef<HTMLInputElement>(null);

  /** Adds a pasted or uploaded list (plain names or a Moxfield export with rarity tags). */
  const importList = async (text = list) => {
    const entries = parseCardList(text);
    if (!entries.length) return;
    const fallback = addAs,
      failed: string[] = [],
      found: (Card & { tagged: boolean })[] = [];
    setBusy(true);
    let done = 0,
      next = 0;
    const worker = async () => {
      while (next < entries.length) {
        const e = entries[next++];
        try {
          const res = await fetch("/api/scryfall/oldest?name=" + encodeURIComponent(e.name));
          const body = await res.json();
          if (!res.ok) throw new Error(body.error ?? "error " + res.status);
          found.push({ name: body.name, img: body.img, rarity: e.rarity ?? fallback, tagged: !!e.rarity });
        } catch {
          failed.push(e.line);
        }
        setStatus(`Looking up ${++done} of ${entries.length}`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, entries.length) }, worker));
    // Keep the list's order, not the order the lookups came back in.
    const order = new Map(entries.map((e, i) => [e.name.toLowerCase(), i]));
    const rank = (n: string) => order.get(n.toLowerCase()) ?? order.size;
    found.sort((a, b) => rank(a.name) - rank(b.name));
    // Counted against the cards as they are now (the update itself may run later).
    const had = new Map(p.cards.map((c) => [c.name, c.rarity]));
    const added = found.filter((c) => !had.has(c.name)).length;
    const changed = found.filter((c) => c.tagged && had.has(c.name) && had.get(c.name) !== c.rarity).length;
    update((x) => {
      const cards = [...x.cards];
      for (const { tagged, ...c } of found) {
        const i = cards.findIndex((y) => y.name === c.name);
        if (i < 0) cards.push(c);
        else if (tagged && cards[i].rarity !== c.rarity) cards[i] = { ...cards[i], rarity: c.rarity };
      }
      return { ...x, cards };
    });
    const untagged = found.filter((c) => !c.tagged).length;
    setBusy(false);
    setList(failed.join("\n"));
    setStatus(
      [
        `Added ${added} card${added === 1 ? "" : "s"}`,
        changed ? `${changed} rarit${changed === 1 ? "y" : "ies"} updated` : "",
        untagged ? `${untagged} without a rarity tag added as ${fallback}` : "",
        failed.length ? `${failed.length} not found (left in the box)` : "",
      ]
        .filter(Boolean)
        .join(" · ") + ".",
    );
  };

  const sizeInput = (
    <input
      type="number"
      min={1}
      max={100}
      value={p.size}
      onChange={(e) =>
        update((x) => ({
          ...x,
          size: Math.min(100, Math.max(1, Math.floor(Number(e.target.value) || 1))),
        }))
      }
    />
  );

  return (
    <>
      {top && <div className="pe-bar">{top}</div>}
      {above}

      <section className="pe-main">
        <div className="pe-preview">
          <div className="wrap">
            <PackWrapper pack={p} />
          </div>
          <Opener pack={p} />
        </div>

        <div className="pe-settings">
          <h2>Pack details</h2>
          <div className="pe-fields">
            <label className="pe-field">
              <span>Name</span>
              <input
                value={p.name}
                maxLength={60}
                onChange={(e) => update((x) => ({ ...x, name: e.target.value }))}
              />
            </label>
            <label className="pe-field">
              <span>Cards per pack</span>
              {sizeInput}
            </label>
          </div>

          <h3 className="pe-sub">Colours</h3>
          <div className="pe-mana" role="group" aria-label="Colours this pack represents">
            {MANA.map((m) => {
              const on = (p.colors ?? "").includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  className={"raw" + (on ? " on" : "")}
                  aria-pressed={on}
                  title={MANA_NAMES[m]}
                  onClick={() =>
                    update((x) => {
                      const cur = x.colors ?? "";
                      const next = cur.includes(m) ? cur.replace(m, "") : cur + m;
                      return { ...x, colors: MANA.filter((c) => next.includes(c)).join("") };
                    })
                  }
                >
                  <img src={`/mana/${m}.svg`} alt={MANA_NAMES[m]} width={34} height={34} />
                </button>
              );
            })}
          </div>

          <h3 className="pe-sub">Odds</h3>
          <table className="pe-odds">
            <thead>
              <tr>
                <th>Rarity</th>
                <th>Guaranteed</th>
                <th>Weight</th>
                <th>Cards</th>
              </tr>
            </thead>
            <tbody>
              {RARITIES.map((r) => (
                <tr key={r}>
                  <td>
                    <span className={"pe-rar " + r}>{capitalize(r)}</span>
                  </td>
                  {(["g", "w"] as const).map((k) => (
                    <td key={k}>
                      <input
                        type="number"
                        min={0}
                        aria-label={r + (k === "g" ? " guaranteed" : " weight")}
                        value={p.odds[r][k]}
                        onChange={(e) => setOdds(r, k, e.target.value)}
                      />
                    </td>
                  ))}
                  <td className="pe-num">{p.cards.filter((c) => c.rarity === r).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted pe-help">
            Guaranteed cards are drawn first. Each remaining slot picks a rarity in
            proportion to the weights.
          </p>

          <div className="pe-upgrade">
            <label className="pe-check">
              <input
                type="checkbox"
                checked={!!up.rareSlots}
                onChange={(e) => setUp({ rareSlots: e.target.checked || undefined })}
              />
              Guaranteed rares can be mythic
            </label>
            <label className="pe-check">
              <input
                type="checkbox"
                checked={up.chance > 0}
                onChange={(e) => setUp({ chance: e.target.checked ? 10 : 0 })}
              />
              Every slot has a chance to be rare or mythic
            </label>
            {up.chance > 0 && (
              <label className="pe-inline pe-chance">
                Chance per common or uncommon slot{" "}
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={up.chance}
                  onChange={(e) => setUp({ chance: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                />{" "}
                %
              </label>
            )}
            {upOn && (
              <div className="pe-split">
                <span className="pe-inline">Rare or mythic slot</span>
                <label>
                  <span className="pe-rar rare">Rare</span>
                  <input
                    type="number"
                    min={0}
                    aria-label="Rare share"
                    value={up.rare}
                    onChange={(e) => setUp({ rare: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </label>
                <label>
                  <span className="pe-rar mythic">Mythic</span>
                  <input
                    type="number"
                    min={0}
                    aria-label="Mythic share"
                    value={up.mythic}
                    onChange={(e) => setUp({ mythic: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </label>
                <span className="muted">
                  = {pct(up.rare, up.rare + up.mythic)} rare, {pct(up.mythic, up.rare + up.mythic)} mythic
                </span>
              </div>
            )}
          </div>

          <div className="pe-row pe-avg">
            <span className="muted" role="status">
              Average pack:{" "}
              {RARITIES.map((r, i) => (
                <span key={r}>
                  {i > 0 && " · "}
                  <span className={"pe-rar " + r}>{average[r].toFixed(average[r] < 1 && average[r] > 0 ? 2 : 1)}</span>{" "}
                  {r}
                </span>
              ))}
            </span>
            <button
              type="button"
              className="small ghost"
              onClick={() => update((x) => ({ ...x, size: 10, odds: standardOdds() }))}
              title="10 cards: 6 commons, 3 uncommons and a rare or mythic (70% rare, 30% mythic)"
            >
              Standard booster
            </button>
          </div>

          <h3 className="pe-sub">Cover art</h3>
          <div className="pe-search pe-cover">
            <CardSearch
              label="Search a card"
              small
              onCover={(c) =>
                update((x) => ({
                  ...x,
                  cover: { art: c.art, artist: c.artist },
                }))
              }
            />
          </div>
          {!p.cover && (
            <p className="muted pe-help">
              Pick any card’s art for the wrapper. The artist is credited on the pack.
            </p>
          )}
        </div>
      </section>

      <section>
        <div className="pe-head">
          <h2>
            Cards in this pack <span className="pe-count">{p.cards.length}</span>
          </h2>
          {p.cards.length > 0 && (
            <div className="filters">
              <label className="pe-inline">
                Sort by{" "}
                <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                  {Object.entries(SORTS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="link"
                onClick={() => setDesc((d) => !d)}
                aria-label="Reverse the order"
              >
                {desc ? "↑ Reverse" : "↓ Reverse"}
              </button>
              <button
                className="small"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(moxfieldList(p.cards));
                    setExportMsg(
                      "Copied. In Moxfield, open a deck, choose Import (or Bulk Edit) and paste. Rarities come in as tags.",
                    );
                  } catch {
                    setExportMsg("Couldn’t copy. Use Download instead.");
                  }
                }}
              >
                Copy for Moxfield
              </button>
              <button
                className="small"
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob([moxfieldList(p.cards) + "\n"], { type: "text/plain" }),
                  );
                  const a = Object.assign(document.createElement("a"), {
                    href: url,
                    download: (p.name || "pack") + " (Moxfield).txt",
                  });
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Download .txt
              </button>
            </div>
          )}
        </div>
        {exportMsg && (
          <p role="status" className="muted">
            {exportMsg}
          </p>
        )}

          <div className="pe-add">
            <div className="pe-search">
              <h3 className="pe-sub">Search</h3>
              <CardSearch
                label="Card name"
                addAs={addAs}
                setAddAs={setAddAs}
                has={(name) => p.cards.some((c) => c.name === name)}
                onAdd={(c) =>
                  update((x) =>
                    x.cards.some((y) => y.name === c.name)
                      ? x
                      : {
                          ...x,
                          cards: [...x.cards, { name: c.name, img: c.img, rarity: addAs }],
                        },
                  )
                }
              />
            </div>
            <div className="pe-paste">
              <h3 className="pe-sub">Import a list</h3>
              <label className="pe-field">
                <span>Names or a Moxfield export · #Rare-style tags set rarity · untagged: {addAs}</span>
                <textarea
                  rows={4}
                  placeholder={"1 Lightning Bolt #Common\n1 Shivan Dragon #Rare\nSavannah Lions"}
                  value={list}
                  onChange={(e) => setList(e.target.value)}
                />
              </label>
              <div className="pe-row">
                <button onClick={() => importList()} disabled={busy || !list.trim()}>
                  Add cards
                </button>
                <label className={"button ghost small" + (busy ? " off" : "")}>
                  Import file
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".txt,text/plain"
                    disabled={busy}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) await importList(await f.text());
                      if (fileInput.current) fileInput.current.value = "";
                    }}
                  />
                </label>
                <span role="status" className="muted">
                  {status}
                </span>
              </div>
            </div>
          </div>

        {p.cards.length ? (
          <div className="grid pe-cards">
            {shown.map((c) => (
              <div key={c.name} className={"pe-card" + (flags?.[c.name] ? " pe-flag" : "")}>
                <img src={c.img} alt={c.name} loading="lazy" decoding="async" />
                {flags?.[c.name] && (
                  <span className="pe-flagmark" title={flags[c.name]} aria-label={flags[c.name]}>
                    ⚠
                  </span>
                )}
                  <div className="pe-tile">
                    <select
                      aria-label={"Rarity of " + c.name}
                      value={c.rarity}
                      onChange={(e) =>
                        update((x) => ({
                          ...x,
                          cards: x.cards.map((y) =>
                            y.name === c.name ? { ...y, rarity: e.target.value as Rarity } : y,
                          ),
                        }))
                      }
                    >
                      {RARITIES.map((r) => (
                        <option key={r} value={r}>
                          {capitalize(r)}
                        </option>
                      ))}
                    </select>
                    <button
                      className="pe-x"
                      aria-label={"Remove " + c.name}
                      title="Remove"
                      onClick={() =>
                        update((x) => ({
                          ...x,
                          cards: x.cards.filter((y) => y.name !== c.name),
                        }))
                      }
                    >
                      ✕
                    </button>
                  </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="pe-empty">No cards yet. Search for cards or paste a list above.</p>
        )}
      </section>
    </>
  );
}

/** Type, colors and mana value for the pack's cards, fetched as cards are added. */
function useCardFacts(cards: Card[]) {
  const [facts, setFacts] = useState<Record<string, CardFacts>>({});
  const asked = useRef(new Set<string>());
  const key = cards.map((c) => c.name).join("\n");
  useEffect(() => {
    const names = key.split("\n").filter((n) => n && !asked.current.has(n));
    if (!names.length) return;
    const timer = setTimeout(async () => {
      names.forEach((n) => asked.current.add(n));
      try {
        const res = await fetch("/api/cards/details", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ names }),
        });
        if (!res.ok) throw new Error();
        const list: (CardFacts & { name: string })[] = await res.json();
        setFacts((f) => ({
          ...f,
          ...Object.fromEntries(list.map((c) => [c.name, c])),
        }));
      } catch {
        names.forEach((n) => asked.current.delete(n));
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [key]);
  return facts;
}

const pct = (a: number, total: number) => (total > 0 ? Math.round((a / total) * 100) : 0) + "%";

/**
 * How many cards of each rarity an average pack holds, from rolling it many
 * times: with the pack's own card list when it has one (a rarity with few
 * cards runs out), else with a big made-up list.
 */
function useAverage(p: Pack): Record<Rarity, number> {
  const pool = useMemo(() => {
    if (p.cards.length) return p.cards.map((c) => ({ rarity: c.rarity }));
    return RARITIES.flatMap((rarity) => Array.from({ length: 100 }, () => ({ rarity })));
  }, [p.cards]);
  return useMemo(() => {
    const n = 800;
    const sum = { common: 0, uncommon: 0, rare: 0, mythic: 0 } as Record<Rarity, number>;
    // A fixed seed, so the server and the browser print the same numbers.
    let seed = 0x2f6b1c3d;
    const rng = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < n; i++) for (const c of rollPack(pool, p.size, p.odds, rng)) sum[c.rarity]++;
    for (const r of RARITIES) sum[r] /= n;
    return sum;
  }, [pool, p.size, p.odds]);
}
