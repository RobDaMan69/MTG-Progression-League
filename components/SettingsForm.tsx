'use client';
import { useState } from 'react';
import Link from 'next/link';
import { LIMITS, settingsProblems, type LeagueSettings } from '@/lib/settings';
import { TIEBREAK_LABELS, VISIBILITY_LABELS } from '@/lib/describe';
import { saveSettings } from '@/app/leagues/actions';

type Range = readonly [number, number];

function Num({
  label,
  value,
  range,
  onChange,
}: {
  label: string;
  value: number;
  range: Range;
  onChange: (n: number) => void;
}) {
  // Keep what the person typed (even "" while editing); store a clamped number.
  const [text, setText] = useState(String(value));
  return (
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
  );
}

function Radio<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <>
      {options.map(([v, label]) => (
        <p key={v}>
          <label>
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /> {label}
          </label>
        </p>
      ))}
    </>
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

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await saveSettings(leagueId, name, s);
    setBusy(false);
    setMsg(r.ok ? 'Settings saved.' : r.error);
    if (r.ok) setDirty(false);
  };

  return (
    <form onSubmit={save}>
      <section>
        <p>
          <label>
            League name{' '}
            <input
              value={name}
              maxLength={80}
              required
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
            />
          </label>
        </p>

        <fieldset>
          <legend>Players</legend>
          <p>
            Between <Num label="Minimum players" value={s.minPlayers} range={LIMITS.players} onChange={(n) => set({ minPlayers: n })} /> and{' '}
            <Num label="Maximum players" value={s.maxPlayers} range={LIMITS.players} onChange={(n) => set({ maxPlayers: n })} /> players.
          </p>
          <p className="muted">The invite link is on the Overview tab.</p>
        </fieldset>

        <fieldset>
          <legend>Packs per round</legend>
          <Radio
            name="openingMode"
            value={s.openingMode}
            onChange={(v) => set({ openingMode: v })}
            options={[
              ['free', 'Players choose any of the league’s packs'],
              ['master', 'Each round starts with Master Packs, whose rares and mythics unlock which packs players can open'],
            ]}
          />
          {s.openingMode === 'master' && (
            <>
              <p>
                Every player first opens{' '}
                <Num label="Master Packs per round" value={s.masterPacks} range={LIMITS.masterPacks} onChange={(n) => set({ masterPacks: n })} />{' '}
                Master Pack(s) each round. Each rare or mythic they pull unlocks every pack that card is in. Then they open the
                packs below, in any mix of unlocked packs.
              </p>
              <p>
                Each Master Pack has{' '}
                <Num label="Cards per Master Pack" value={s.masterSize} range={LIMITS.masterSize} onChange={(n) => set({ masterSize: n })} />{' '}
                cards, including at least{' '}
                <Num label="Guaranteed rares per Master Pack" value={s.masterRares} range={LIMITS.masterRares} onChange={(n) => set({ masterRares: n })} />{' '}
                rare(s). The rest are commons and up to 3 uncommons, and each of those has a{' '}
                <Num label="Upgrade chance (%)" value={s.masterUpgrade} range={LIMITS.percent} onChange={(n) => set({ masterUpgrade: n })} />
                % chance to be a rare or mythic instead (
                <Num label="Mythic share of upgrades (%)" value={s.masterMythic} range={LIMITS.percent} onChange={(n) => set({ masterMythic: n })} />
                % mythic, the rest rare).
              </p>
              <p className="muted">
                The league makes its Master Pack when it starts: one copy of every card from the packs on the Packs tab.
              </p>
            </>
          )}
          {s.openingMode === 'master' && <p>Then, after the Master Packs:</p>}
          {rounds.map((n, i) => (
            <p key={i}>
              Round {i + 1}
              {i === rounds.length - 1 && rounds.length > 1 ? ' and every later round' : ''}
              {i === 0 && rounds.length === 1 ? ' and every later round' : ''}:{' '}
              <Num
                key={`${i}-${rounds.length}`}
                label={`Packs in round ${i + 1}`}
                value={n}
                range={LIMITS.packs}
                onChange={(v) => set({ packsByRound: rounds.map((x, j) => (j === i ? v : x)) })}
              />{' '}
              packs
              {i > 0 && i === rounds.length - 1 && (
                <>
                  {' '}
                  <button type="button" className="link" onClick={() => set({ packsByRound: rounds.slice(0, -1) })}>
                    Remove
                  </button>
                </>
              )}
            </p>
          ))}
          {rounds.length < LIMITS.rounds && (
            <button type="button" onClick={() => set({ packsByRound: [...rounds, rounds[rounds.length - 1]] })}>
              Set a different number for round {rounds.length + 1}
            </button>
          )}
        </fieldset>

        <fieldset>
          <legend>Choosing packs</legend>
          <p>
            {packNames.length
              ? `Packs players can open: ${packNames.join(', ')}.`
              : 'No packs chosen yet.'}{' '}
            <Link href={`/leagues/${leagueId}/packs`}>Choose packs</Link>
          </p>
          <Radio
            name="packChoice"
            value={s.packChoice}
            onChange={(v) => set({ packChoice: v })}
            options={[
              ['any', 'Players can pick any mix of pack types'],
              ['limited', 'Players can pick only a limited number of each pack type per round'],
            ]}
          />
          {s.packChoice === 'limited' && (
            <p>
              At most{' '}
              <Num label="Packs of each type per round" value={s.maxPerPackType} range={LIMITS.perType} onChange={(n) => set({ maxPerPackType: n })} />{' '}
              of each pack type per round.
            </p>
          )}
          <p className="muted">Cards per pack are part of each pack’s design, in your pack collection.</p>
        </fieldset>

        <fieldset>
          <legend>Winning</legend>
          <p>
            First to <Num label="Wins needed" value={s.winsToWin} range={LIMITS.wins} onChange={(n) => set({ winsToWin: n })} /> wins.
          </p>
          <p>If two players reach that in the same round:</p>
          <Radio
            name="tiebreak"
            value={s.tiebreak}
            onChange={(v) => set({ tiebreak: v })}
            options={Object.entries(TIEBREAK_LABELS) as [LeagueSettings['tiebreak'], string][]}
          />
        </fieldset>

        <fieldset>
          <legend>Matches</legend>
          <p>
            <Num label="Opponents per round" value={s.opponentsPerRound} range={LIMITS.opponents} onChange={(n) => set({ opponentsPerRound: n })} />{' '}
            opponents per round.
          </p>
          <Radio
            name="format"
            value={s.matchFormat}
            onChange={(v) => set({ matchFormat: v })}
            options={[
              ['bo1', 'Single game'],
              ['bo3', 'Best of three'],
            ]}
          />
          <p>With an odd number of players:</p>
          <Radio
            name="odd"
            value={s.oddPlayers}
            onChange={(v) => set({ oddPlayers: v })}
            options={[
              ['bye', 'Someone gets a bye'],
              ['extra_match', 'Someone plays an extra match'],
            ]}
          />
          {s.oddPlayers === 'bye' && (
            <p>
              <label>
                <input type="checkbox" checked={s.byeIsWin} onChange={(e) => set({ byeIsWin: e.target.checked })} /> A bye counts as a win
              </label>
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>Decks</legend>
          <p>
            At least <Num label="Minimum deck size" value={s.minDeckSize} range={LIMITS.deck} onChange={(n) => set({ minDeckSize: n })} /> cards.
          </p>
          <p>
            <label>
              <input type="checkbox" checked={s.freeBasics} onChange={(e) => set({ freeBasics: e.target.checked })} /> Basic lands are free and
              unlimited
            </label>
          </p>
        </fieldset>

        <fieldset>
          <legend>Catch-up packs</legend>
          <p>
            <label>
              <input type="checkbox" checked={s.catchUp.enabled} onChange={(e) => set({ catchUp: { ...s.catchUp, enabled: e.target.checked } })} />{' '}
              Give extra packs to players who fall behind
            </label>
          </p>
          {s.catchUp.enabled && (
            <p>
              Players{' '}
              <Num label="Wins behind" value={s.catchUp.behindBy} range={LIMITS.behindBy} onChange={(n) => set({ catchUp: { ...s.catchUp, behindBy: n } })} />{' '}
              or more wins behind the leader get{' '}
              <Num label="Extra packs" value={s.catchUp.packs} range={LIMITS.catchUpPacks} onChange={(n) => set({ catchUp: { ...s.catchUp, packs: n } })} />{' '}
              extra pack(s) next round.
            </p>
          )}
          <p>
            Players who win every match in a round (x-0) get{' '}
            <Num label="Extra packs for x-0" value={s.rewards.unbeatenPacks} range={LIMITS.rewards} onChange={(n) => set({ rewards: { ...s.rewards, unbeatenPacks: n } })} />{' '}
            extra pack(s) next round.
          </p>
          <p>
            Players who lose every match in a round (0-x) can craft{' '}
            <Num label="Crafts for 0-x" value={s.rewards.winlessCrafts} range={LIMITS.rewards} onChange={(n) => set({ rewards: { ...s.rewards, winlessCrafts: n } })} />{' '}
            card(s) next round: any rare or mythic from a pack they open that round.
          </p>
          <p className="muted">Set either to 0 to turn it off. Byes don’t count, and playoffs give no rewards.</p>
        </fieldset>

        <fieldset>
          <legend>Privacy</legend>
          <p>Players can see each other’s collections and decks:</p>
          <Radio
            name="visibility"
            value={s.visibility}
            onChange={(v) => set({ visibility: v })}
            options={Object.entries(VISIBILITY_LABELS) as [LeagueSettings['visibility'], string][]}
          />
        </fieldset>

        {problems.map((p) => (
          <p key={p} className="error">
            {p}
          </p>
        ))}
        <button disabled={busy || problems.length > 0}>Save settings</button>{' '}
        <span role="status" className={msg && msg !== 'Settings saved.' ? 'error' : ''}>
          {msg || (dirty ? 'You have unsaved changes.' : '')}
        </span>
      </section>
    </form>
  );
}
