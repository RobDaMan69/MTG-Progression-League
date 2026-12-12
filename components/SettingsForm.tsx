'use client';
import { useState } from 'react';
import Link from 'next/link';
import { LIMITS, settingsProblems, type LeagueSettings } from '@/lib/settings';
import { TIEBREAK_LABELS, TIEBREAK_SHORT, VISIBILITY_LABELS, VISIBILITY_SHORT } from '@/lib/describe';
import { saveSettings } from '@/app/leagues/actions';

type Range = readonly [number, number];

/** A number with − and + either side; typing works too. The stored value is always clamped. */
function Num({ label, value, range, onChange, unit }: { label: string; value: number; range: Range; onChange: (n: number) => void; unit?: string }) {
  const [text, setText] = useState(String(value));
  const set = (n: number) => {
    const v = Math.min(range[1], Math.max(range[0], n));
    setText(String(v));
    onChange(v);
  };
  return (
    <span className="num">
      <button type="button" className="raw" aria-label={`Less: ${label}`} disabled={value <= range[0]} onClick={() => set(value - 1)}>
        −
      </button>
      <input
        type="number"
        aria-label={label}
        min={range[0]}
        max={range[1]}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Math.round(Number(e.target.value));
          if (e.target.value !== '' && Number.isFinite(n)) onChange(Math.min(range[1], Math.max(range[0], n)));
        }}
        onBlur={() => setText(String(value))}
      />
      {unit && <span className="unit">{unit}</span>}
      <button type="button" className="raw" aria-label={`More: ${label}`} disabled={value >= range[1]} onClick={() => set(value + 1)}>
        +
      </button>
    </span>
  );
}

/** A row of choices, one lit. */
function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" className="raw" role="radio" aria-checked={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </span>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="raw switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span className="knob" />
    </button>
  );
}

/** One option: its name (and a short line of help) on the left, the control on the right. */
function Opt({ name, hint, sub, children }: { name: string; hint?: React.ReactNode; sub?: boolean; children: React.ReactNode }) {
  return (
    <div className={'opt' + (sub ? ' sub' : '')}>
      <div className="opt-l">
        <span className="opt-name">{name}</span>
        {hint && <span className="opt-hint">{hint}</span>}
      </div>
      <div className="opt-c">{children}</div>
    </div>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="optgroup">
      <h2>{title}</h2>
      {note && <p className="shelf-note">{note}</p>}
      <div className="opts">{children}</div>
    </section>
  );
}

export default function SettingsForm({
  leagueId,
  name: initialName,
  initial,
  packNames,
  playersJoined,
}: {
  leagueId: string;
  name: string;
  initial: LeagueSettings;
  packNames: string[];
  playersJoined: number;
}) {
  const [name, setName] = useState(initialName);
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const set = (patch: Partial<LeagueSettings>) => {
    setS((x) => ({ ...x, ...patch }));
    setDirty(true);
    setMsg('');
  };
  const problems = settingsProblems(s, playersJoined);
  const rounds = s.packsByRound;
  const master = s.openingMode === 'master';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await saveSettings(leagueId, name, s);
    setBusy(false);
    setMsg(r.ok ? 'Saved.' : r.error);
    if (r.ok) setDirty(false);
  };

  return (
    <form onSubmit={save} className="settings">
      <Group title="League">
        <Opt name="Name">
          <input
            className="namefield"
            value={name}
            maxLength={80}
            required
            aria-label="League name"
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
              setMsg('');
            }}
          />
        </Opt>
        <Opt name="Players" hint={`${playersJoined} joined so far`}>
          <Num label="Minimum players" value={s.minPlayers} range={LIMITS.players} onChange={(n) => set({ minPlayers: n })} />
          <span className="to">to</span>
          <Num label="Maximum players" value={s.maxPlayers} range={LIMITS.players} onChange={(n) => set({ maxPlayers: n })} />
        </Opt>
      </Group>

      <Group title="Packs">
        <Opt
          name="Opening"
          hint={master ? 'Rares and mythics from Master Packs unlock the packs they’re in.' : 'Players open any of the league’s packs.'}
        >
          <Seg
            label="Opening"
            value={s.openingMode}
            onChange={(v) => set({ openingMode: v })}
            options={[
              ['master', 'Master Packs'],
              ['free', 'Free pick'],
            ]}
          />
        </Opt>
        {master && (
          <>
            <Opt sub name="Master Packs a round">
              <Num label="Master Packs per round" value={s.masterPacks} range={LIMITS.masterPacks} onChange={(n) => set({ masterPacks: n })} />
            </Opt>
            <Opt sub name="Cards in a Master Pack">
              <Num label="Cards per Master Pack" value={s.masterSize} range={LIMITS.masterSize} onChange={(n) => set({ masterSize: n })} />
            </Opt>
            <Opt sub name="Guaranteed rares">
              <Num label="Guaranteed rares per Master Pack" value={s.masterRares} range={LIMITS.masterRares} onChange={(n) => set({ masterRares: n })} />
            </Opt>
            <Opt sub name="Upgrade chance" hint="Each common or uncommon can turn rare or mythic.">
              <Num label="Upgrade chance" unit="%" value={s.masterUpgrade} range={LIMITS.percent} onChange={(n) => set({ masterUpgrade: n })} />
            </Opt>
            <Opt sub name="Mythic share" hint="Of the upgrades; the rest are rares.">
              <Num label="Mythic share of upgrades" unit="%" value={s.masterMythic} range={LIMITS.percent} onChange={(n) => set({ masterMythic: n })} />
            </Opt>
          </>
        )}
        {rounds.map((n, i) => {
          const last = i === rounds.length - 1;
          return (
            <Opt
              key={i}
              name={rounds.length === 1 ? (master ? 'Packs a round, after Master Packs' : 'Packs a round') : `Round ${i + 1}${last ? ' and later' : ''}`}
              hint={i === 0 && rounds.length > 1 && master ? 'After Master Packs' : undefined}
            >
              {i > 0 && last && (
                <button type="button" className="link" onClick={() => set({ packsByRound: rounds.slice(0, -1) })}>
                  Remove
                </button>
              )}
              <Num
                key={`${i}-${rounds.length}`}
                label={`Packs in round ${i + 1}`}
                value={n}
                range={LIMITS.packs}
                onChange={(v) => set({ packsByRound: rounds.map((x, j) => (j === i ? v : x)) })}
              />
            </Opt>
          );
        })}
        {rounds.length < LIMITS.rounds && (
          <Opt name={`Round ${rounds.length + 1}`} hint="Give a round its own number of packs.">
            <button type="button" className="ghost small" onClick={() => set({ packsByRound: [...rounds, rounds[rounds.length - 1]] })}>
              Add round
            </button>
          </Opt>
        )}
        <Opt name="Pack choice">
          <Seg
            label="Pack choice"
            value={s.packChoice}
            onChange={(v) => set({ packChoice: v })}
            options={[
              ['any', 'Any mix'],
              ['limited', 'Limited'],
            ]}
          />
        </Opt>
        {s.packChoice === 'limited' && (
          <Opt sub name="Most of one pack a round">
            <Num label="Packs of each type per round" value={s.maxPerPackType} range={LIMITS.perType} onChange={(n) => set({ maxPerPackType: n })} />
          </Opt>
        )}
        <Opt name="League packs" hint={packNames.length ? packNames.join(', ') : 'None chosen yet'}>
          <Link className="button ghost small" href={`/leagues/${leagueId}/packs`}>
            Choose · {packNames.length}
          </Link>
        </Opt>
      </Group>

      <Group title="Matches">
        <Opt name="Wins to win">
          <Num label="Wins needed" value={s.winsToWin} range={LIMITS.wins} onChange={(n) => set({ winsToWin: n })} />
        </Opt>
        <Opt name="Opponents a round">
          <Num label="Opponents per round" value={s.opponentsPerRound} range={LIMITS.opponents} onChange={(n) => set({ opponentsPerRound: n })} />
        </Opt>
        <Opt name="Format">
          <Seg
            label="Match format"
            value={s.matchFormat}
            onChange={(v) => set({ matchFormat: v })}
            options={[
              ['bo1', 'Single game'],
              ['bo3', 'Best of 3'],
            ]}
          />
        </Opt>
        <Opt name="Odd player count">
          <Seg
            label="With an odd number of players"
            value={s.oddPlayers}
            onChange={(v) => set({ oddPlayers: v })}
            options={[
              ['bye', 'Bye'],
              ['extra_match', 'Extra match'],
            ]}
          />
        </Opt>
        {s.oddPlayers === 'bye' && (
          <Opt sub name="A bye counts as a win">
            <Switch label="A bye counts as a win" on={s.byeIsWin} onChange={(v) => set({ byeIsWin: v })} />
          </Opt>
        )}
        <Opt name="Tiebreak" hint={TIEBREAK_LABELS[s.tiebreak]}>
          <Seg
            label="Tiebreak"
            value={s.tiebreak}
            onChange={(v) => set({ tiebreak: v })}
            options={Object.entries(TIEBREAK_SHORT) as [LeagueSettings['tiebreak'], string][]}
          />
        </Opt>
      </Group>

      <Group title="Decks">
        <Opt name="Minimum size">
          <Num label="Minimum deck size" value={s.minDeckSize} range={LIMITS.deck} onChange={(n) => set({ minDeckSize: n })} />
        </Opt>
        <Opt name="Free basic lands" hint="Free and unlimited.">
          <Switch label="Basic lands are free and unlimited" on={s.freeBasics} onChange={(v) => set({ freeBasics: v })} />
        </Opt>
      </Group>

      <Group title="Rewards" note="Given the next round. 0 turns one off; byes and playoffs don’t count.">
        <Opt name="Unbeaten (x-0)" hint="Extra packs.">
          <Num label="Extra packs for x-0" value={s.rewards.unbeatenPacks} range={LIMITS.rewards} onChange={(n) => set({ rewards: { ...s.rewards, unbeatenPacks: n } })} />
        </Opt>
        <Opt name="Winless (0-x)" hint="Crafts: any rare from a pack opened that round.">
          <Num label="Crafts for 0-x" value={s.rewards.winlessCrafts} range={LIMITS.rewards} onChange={(n) => set({ rewards: { ...s.rewards, winlessCrafts: n } })} />
        </Opt>
        <Opt name="Catch-up packs" hint="For players behind the leader.">
          <Switch label="Catch-up packs" on={s.catchUp.enabled} onChange={(v) => set({ catchUp: { ...s.catchUp, enabled: v } })} />
        </Opt>
        {s.catchUp.enabled && (
          <>
            <Opt sub name="Wins behind">
              <Num label="Wins behind" value={s.catchUp.behindBy} range={LIMITS.behindBy} onChange={(n) => set({ catchUp: { ...s.catchUp, behindBy: n } })} />
            </Opt>
            <Opt sub name="Extra packs">
              <Num label="Extra packs" value={s.catchUp.packs} range={LIMITS.catchUpPacks} onChange={(n) => set({ catchUp: { ...s.catchUp, packs: n } })} />
            </Opt>
          </>
        )}
      </Group>

      <Group title="Privacy">
        <Opt name="Others’ cards and decks" hint={VISIBILITY_LABELS[s.visibility]}>
          <Seg
            label="Players can see each other’s collections and decks"
            value={s.visibility}
            onChange={(v) => set({ visibility: v })}
            options={Object.entries(VISIBILITY_SHORT) as [LeagueSettings['visibility'], string][]}
          />
        </Opt>
      </Group>

      <div className="savebar">
        <div>
          {problems.length > 0 ? (
            <ul className="problems">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <span role="status" className={'state' + (msg && msg !== 'Saved.' ? ' error' : dirty ? ' dirty' : '')}>
              {msg || (dirty ? 'Unsaved changes' : 'All saved')}
            </span>
          )}
        </div>
        <button disabled={busy || problems.length > 0 || !dirty}>Save</button>
      </div>
    </form>
  );
}
