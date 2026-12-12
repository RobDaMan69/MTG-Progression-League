"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { RARITIES, type Card, type Pack, type Rarity } from "@/lib/packs";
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
}: {
  pack: Pack;
  update: (fn: (p: Pack) => Pack) => void;
  top?: React.ReactNode;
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
              <div key={c.name} className="pe-card">
                <img src={c.img} alt={c.name} loading="lazy" decoding="async" />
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
