'use client';
import { useEffect, useRef, useState } from 'react';
import { LIMITS, settingsProblems, type LeagueSettings } from '@/lib/settings';
import { TIEBREAK_LABELS, TIEBREAK_SHORT, VISIBILITY_LABELS, VISIBILITY_SHORT } from '@/lib/describe';
import { saveSettings } from '@/app/leagues/actions';

type Range = readonly [number, number];

/** A number with − and + either side; typing works too. The stored value is always clamped. */
function Num({ label, value, range, onChange, unit }: { label: string; value: number; range: Range; onChange: (n: number) => void; unit?: string }) {
  const [text, setText] = useState(String(value));
  const typing = useRef(false);
  // Follow changes made elsewhere (a preset tile), but not while being typed in.
  useEffect(() => {
    if (!typing.current) setText(String(value));
  }, [value]);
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
        onFocus={() => (typing.current = true)}
        onChange={(e) => {
          setText(e.target.value);
          const n = Math.round(Number(e.target.value));
          if (e.target.value !== '' && Number.isFinite(n)) onChange(Math.min(range[1], Math.max(range[0], n)));
        }}
        onBlur={() => {
          typing.current = false;
          setText(String(value));
        }}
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

/** A big tile for the main choices: a large value, a name and one short line. */
function Choice({ on, big, name, sub, onClick }: { on: boolean; big: string; name?: string; sub?: string; onClick: () => void }) {
  return (
    <button type="button" className="raw choice" aria-pressed={on} onClick={onClick}>
      <span className="cv">{big}</span>
      {name && <span className="cn">{name}</span>}
      {sub && <span className="cs">{sub}</span>}
    </button>
  );
}

/** League length presets: just the win target. */
const LENGTHS = [
  [5, 'Short'],
  [10, 'Standard'],
  [15, 'Long'],
] as const;

type Status = { kind: 'idle' | 'saving' | 'saved' | 'error'; text?: string };

/**
 * The league's rules, for its creator before the start. The few choices most
 * leagues change come first as big tiles; everything else is folded under
 * "Custom rules". Changes save on their own a moment after the last edit.
 */
export default function SettingsForm({
  leagueId,
  name: initialName,
  initial,
  playersJoined,
}: {
  leagueId: string;
  name: string;
  initial: LeagueSettings;
  playersJoined: number;
}) {
  const [name, setName] = useState(initialName);
  const [s, setS] = useState(initial);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [dirty, setDirty] = useState(0);
  const seq = useRef(0);
  const set = (patch: Partial<LeagueSettings>) => {
    setS((x) => ({ ...x, ...patch }));
    setDirty((d) => d + 1);
  };
  const problems = settingsProblems(s, playersJoined);
  const rounds = s.packsByRound;
  const master = s.openingMode === 'master';

  // Save a moment after the last change, when the rules make sense.
  useEffect(() => {
    if (!dirty) return;
    if (problems.length || !name.trim()) {
      setStatus({ kind: 'idle' });
      return;
    }
    setStatus({ kind: 'saving' });
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const r = await saveSettings(leagueId, name, s);
      if (n !== seq.current) return; // a newer change is on its way
      setStatus(r.ok ? { kind: 'saved' } : { kind: 'error', text: r.error });
    }, 700);
    return () => clearTimeout(t);
    // problems is derived from s; name and s are what change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  const custom = !LENGTHS.some(([w]) => w === s.winsToWin);

  return (
    <form onSubmit={(e) => e.preventDefault()} className="settings">
      <section className="optgroup quick">
        <h2>
          Rules
          <span className={'autosave ' + status.kind} role="status">
            {status.kind === 'saving' ? 'Saving…' : status.kind === 'saved' ? 'Saved' : status.kind === 'error' ? 'Not saved' : ''}
          </span>
        </h2>
        {(problems.length > 0 || status.kind === 'error') && (
          <ul className="problems banner">
            {(problems.length ? problems : [status.text!]).map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <label className="namerow">
          <span className="kicker">Name</span>
          <input
            className="namefield"
            value={name}
            maxLength={80}
            required
            aria-label="League name"
            onChange={(e) => {
              setName(e.target.value);
              setDirty((d) => d + 1);
            }}
          />
        </label>

        <div className="choicerow" role="group" aria-label="League length">
          <span className="kicker">Length</span>
          <div className="choices">
            {LENGTHS.map(([w, label]) => (
              <Choice key={w} on={s.winsToWin === w} big={String(w)} name={label} sub="wins to win" onClick={() => set({ winsToWin: w })} />
            ))}
          </div>
          {custom && <span className="choicenote">Custom: first to {s.winsToWin}</span>}
        </div>

        <div className="choicerow" role="group" aria-label="Opening">
          <span className="kicker">Packs</span>
          <div className="choices two">
            <Choice on={master} big="Master Packs" sub="Rares unlock the packs they’re from" onClick={() => set({ openingMode: 'master' })} />
            <Choice on={!master} big="Free pick" sub="Open any of the league’s packs" onClick={() => set({ openingMode: 'free' })} />
          </div>
        </div>

        <div className="opts">
          <Opt name="Players" hint={`${playersJoined} in the lobby`}>
            <span className="to">up to</span>
            <Num label="Maximum players" value={s.maxPlayers} range={LIMITS.players} onChange={(n) => set({ maxPlayers: n })} />
          </Opt>
          <Opt name="Matches">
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
        </div>
      </section>

      <details className="custom">
        <summary>
          <span>Custom rules</span>
          <span className="cs">Packs per round, rewards, tiebreaks and more</span>
        </summary>

        <Group title="Packs">
          {master && (
            <>
              <Opt name="Master Packs a round">
                <Num label="Master Packs per round" value={s.masterPacks} range={LIMITS.masterPacks} onChange={(n) => set({ masterPacks: n })} />
              </Opt>
              <Opt sub name="Cards in a Master Pack">
                <Num label="Cards per Master Pack" value={s.masterSize} range={LIMITS.masterSize} onChange={(n) => set({ masterSize: n })} />
              </Opt>
              <Opt sub name="Guaranteed rares or mythics">
                <Num label="Guaranteed rares or mythics per Master Pack" value={s.masterRares} range={LIMITS.masterRares} onChange={(n) => set({ masterRares: n })} />
              </Opt>
              <Opt sub name="Upgrade chance" hint="Each other card can turn rare or mythic.">
                <Num label="Upgrade chance" unit="%" value={s.masterUpgrade} range={LIMITS.percent} onChange={(n) => set({ masterUpgrade: n })} />
              </Opt>
              <Opt sub name="Mythic share" hint="Of every rare-or-mythic slot.">
                <Num label="Mythic share" unit="%" value={s.masterMythic} range={LIMITS.percent} onChange={(n) => set({ masterMythic: n })} />
              </Opt>
              <Opt sub name="Power cards" hint="Black Lotus, the Moxen, Time Walk, Ancestral Recall, Sol Ring, Mana Crypt and Gleemox.">
                <Switch label="Power cards in Master Packs" on={s.masterPower} onChange={(v) => set({ masterPower: v })} />
              </Opt>
              {s.masterPower && (
                <Opt sub name="Power card odds" hint="1 Master Pack in this many has one.">
                  <Num label="Master Packs per power card" unit="packs" value={s.masterPowerOdds} range={LIMITS.powerOdds} onChange={(n) => set({ masterPowerOdds: n })} />
                </Opt>
              )}
            </>
          )}
          {rounds.map((n, i) => {
            const last = i === rounds.length - 1;
            return (
              <Opt
                key={i}
                name={rounds.length === 1 ? (master ? 'Packs a round, after Master Packs' : 'Packs a round') : `Round ${i + 1}${last ? ' and later' : ''}`}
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
            <Opt name={`Round ${rounds.length + 1}`} hint="Its own number of packs.">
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
        </Group>

        <Group title="Matches">
          <Opt name="Wins to win">
            <Num label="Wins needed" value={s.winsToWin} range={LIMITS.wins} onChange={(n) => set({ winsToWin: n })} />
          </Opt>
          <Opt name="Opponents a round">
            <Num label="Opponents per round" value={s.opponentsPerRound} range={LIMITS.opponents} onChange={(n) => set({ opponentsPerRound: n })} />
          </Opt>
          <Opt name="Fewest players to start">
            <Num label="Minimum players" value={s.minPlayers} range={LIMITS.players} onChange={(n) => set({ minPlayers: n })} />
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
          <Opt name="Free basic lands">
            <Switch label="Basic lands are free and unlimited" on={s.freeBasics} onChange={(v) => set({ freeBasics: v })} />
          </Opt>
        </Group>

        <Group title="Rewards" note="Given the next round. 0 turns one off.">
          <Opt name="Unbeaten (x-0)" hint="Extra packs">
            <Num label="Extra packs for x-0" value={s.rewards.unbeatenPacks} range={LIMITS.rewards} onChange={(n) => set({ rewards: { ...s.rewards, unbeatenPacks: n } })} />
          </Opt>
          <Opt name="Winless (0-x)" hint="Crafts: any rare from a pack opened that round">
            <Num label="Crafts for 0-x" value={s.rewards.winlessCrafts} range={LIMITS.rewards} onChange={(n) => set({ rewards: { ...s.rewards, winlessCrafts: n } })} />
          </Opt>
          <Opt name="Catch-up packs" hint="For players behind the leader">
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
      </details>
    </form>
  );
}
