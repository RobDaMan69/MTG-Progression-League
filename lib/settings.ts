/**
 * Every league rule, chosen by the creator and stored on the league record
 * (leagues.settings). Nothing here is hard-coded elsewhere: always read the
 * league's settings through normalizeSettings().
 */
export interface LeagueSettings {
  minPlayers: number;
  maxPlayers: number;
  /** Packs each player opens: round 1 first. The last number repeats for later rounds. */
  packsByRound: number[];
  /** 'free': players open any packs. 'master': each round starts with masterPacks Master Packs, and
   *  their rares and mythics unlock which packs the player can open for the rest of the round (packsByRound). */
  openingMode: 'free' | 'master';
  masterPacks: number;
  /** The league's Master Pack, made when the league starts from one copy of every card in its packs:
   *  cards per pack, and how many of them are guaranteed rares. */
  masterSize: number;
  masterRares: number;
  /** Each common or uncommon slot of a Master Pack has masterUpgrade % to be a rare or mythic
   *  instead; masterMythic % of those are mythics. */
  masterUpgrade: number;
  masterMythic: number;
  /** Power cards (Black Lotus, the Moxen, Time Walk…): with masterPower on, 1 Master Pack in
   *  masterPowerOdds swaps a common or uncommon for one of them, picked at random. */
  masterPower: boolean;
  masterPowerOdds: number;
  /** Which packs are available is stored separately (league_pack_types).
   *  'any': choose any available pack types. 'limited': at most maxPerPackType of each per round. */
  packChoice: 'any' | 'limited';
  maxPerPackType: number;
  winsToWin: number;
  opponentsPerRound: number;
  oddPlayers: 'bye' | 'extra_match';
  byeIsWin: boolean;
  minDeckSize: number;
  freeBasics: boolean;
  matchFormat: 'bo1' | 'bo3';
  tiebreak: 'playoff' | 'head_to_head' | 'fewest_losses' | 'shared';
  catchUp: { enabled: boolean; behindBy: number; packs: number };
  /** Rewards for a round's record, given in the next round. 0 turns one off.
   *  unbeatenPacks: extra packs for winning every match (x-0).
   *  winlessCrafts: crafts (any rare or mythic from a pack you open) for losing every match (0-x). */
  rewards: { unbeatenPacks: number; winlessCrafts: number };
  visibility: 'always' | 'after_lock' | 'after_league';
}

export const DEFAULT_SETTINGS: LeagueSettings = {
  minPlayers: 2,
  maxPlayers: 8,
  packsByRound: [3],
  openingMode: 'master',
  masterPacks: 3,
  masterSize: 10,
  masterRares: 1,
  masterUpgrade: 7,
  masterMythic: 30,
  masterPower: true,
  masterPowerOdds: 300,
  packChoice: 'any',
  maxPerPackType: 2,
  winsToWin: 10,
  opponentsPerRound: 3,
  oddPlayers: 'bye',
  byeIsWin: false,
  minDeckSize: 40,
  freeBasics: true,
  matchFormat: 'bo1',
  tiebreak: 'head_to_head',
  catchUp: { enabled: false, behindBy: 3, packs: 1 },
  rewards: { unbeatenPacks: 1, winlessCrafts: 1 },
  visibility: 'after_lock',
};

export const LIMITS = {
  players: [2, 64],
  packs: [0, 50],
  rounds: 30,
  wins: [1, 100],
  opponents: [1, 20],
  deck: [1, 200],
  behindBy: [1, 50],
  catchUpPacks: [1, 10],
  rewards: [0, 5],
  masterPacks: [1, 10],
  masterSize: [1, 30],
  masterRares: [1, 5],
  percent: [0, 100],
  powerOdds: [2, 100000],
  perType: [1, 50],
} as const;

export const CHOICES = {
  packChoice: ['any', 'limited'],
  openingMode: ['free', 'master'],
  oddPlayers: ['bye', 'extra_match'],
  matchFormat: ['bo1', 'bo3'],
  tiebreak: ['playoff', 'head_to_head', 'fewest_losses', 'shared'],
  visibility: ['always', 'after_lock', 'after_league'],
} as const;

const int = (x: unknown, [lo, hi]: readonly [number, number], fallback: number) => {
  const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;
};
const pick = <T extends string>(x: unknown, options: readonly T[], fallback: T): T =>
  options.includes(x as T) ? (x as T) : fallback;
const bool = (x: unknown, fallback: boolean) => (typeof x === 'boolean' ? x : fallback);

/** Turn whatever is stored (possibly old or partial) into complete settings. */
export function normalizeSettings(raw: unknown): LeagueSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const d = DEFAULT_SETTINGS;
  const packs = Array.isArray(s.packsByRound)
    ? s.packsByRound.slice(0, LIMITS.rounds).map((n: unknown) => int(n, LIMITS.packs, 0))
    : [];
  const catchUp = s.catchUp && typeof s.catchUp === 'object' ? s.catchUp : {};
  const rewards = s.rewards && typeof s.rewards === 'object' ? s.rewards : {};
  return {
    minPlayers: int(s.minPlayers, LIMITS.players, d.minPlayers),
    maxPlayers: int(s.maxPlayers, LIMITS.players, d.maxPlayers),
    packsByRound: packs.length ? packs : [...d.packsByRound],
    openingMode: pick(s.openingMode, CHOICES.openingMode, d.openingMode),
    masterPacks: int(s.masterPacks, LIMITS.masterPacks, d.masterPacks),
    masterSize: int(s.masterSize, LIMITS.masterSize, d.masterSize),
    masterRares: int(s.masterRares, LIMITS.masterRares, d.masterRares),
    masterUpgrade: int(s.masterUpgrade, LIMITS.percent, d.masterUpgrade),
    masterMythic: int(s.masterMythic, LIMITS.percent, d.masterMythic),
    masterPower: bool(s.masterPower, d.masterPower),
    masterPowerOdds: int(s.masterPowerOdds, LIMITS.powerOdds, d.masterPowerOdds),
    packChoice: pick(s.packChoice, CHOICES.packChoice, d.packChoice),
    maxPerPackType: int(s.maxPerPackType, LIMITS.perType, d.maxPerPackType),
    winsToWin: int(s.winsToWin, LIMITS.wins, d.winsToWin),
    opponentsPerRound: int(s.opponentsPerRound, LIMITS.opponents, d.opponentsPerRound),
    oddPlayers: pick(s.oddPlayers, CHOICES.oddPlayers, d.oddPlayers),
    byeIsWin: bool(s.byeIsWin, d.byeIsWin),
    minDeckSize: int(s.minDeckSize, LIMITS.deck, d.minDeckSize),
    freeBasics: bool(s.freeBasics, d.freeBasics),
    matchFormat: pick(s.matchFormat, CHOICES.matchFormat, d.matchFormat),
    tiebreak: pick(s.tiebreak, CHOICES.tiebreak, d.tiebreak),
    catchUp: {
      enabled: bool(catchUp.enabled, d.catchUp.enabled),
      behindBy: int(catchUp.behindBy, LIMITS.behindBy, d.catchUp.behindBy),
      packs: int(catchUp.packs, LIMITS.catchUpPacks, d.catchUp.packs),
    },
    rewards: {
      unbeatenPacks: int(rewards.unbeatenPacks, LIMITS.rewards, d.rewards.unbeatenPacks),
      winlessCrafts: int(rewards.winlessCrafts, LIMITS.rewards, d.rewards.winlessCrafts),
    },
    visibility: pick(s.visibility, CHOICES.visibility, d.visibility),
  };
}

/** Problems that make a set of rules unusable. Empty when the settings are fine. */
export function settingsProblems(s: LeagueSettings, playersJoined = 0): string[] {
  const out: string[] = [];
  if (s.minPlayers > s.maxPlayers) out.push('Minimum players can’t be more than maximum players.');
  if (playersJoined > s.maxPlayers)
    out.push(`${playersJoined} players have already joined, so the maximum can’t be lower than that.`);
  if (s.opponentsPerRound > s.maxPlayers - 1)
    out.push(`With at most ${s.maxPlayers} players, each player can face at most ${s.maxPlayers - 1} opponents per round.`);
  if (s.openingMode === 'master' && s.masterRares > s.masterSize)
    out.push('A Master Pack can’t guarantee more rares than it has cards.');
  if (s.packsByRound[0] < 1 && s.openingMode === 'free') out.push('Players need to open at least one pack in round 1.');
  return out;
}

/** Packs each player opens in a given round (1-based). */
export const packsForRound = (s: LeagueSettings, round: number) =>
  s.packsByRound[Math.min(round, s.packsByRound.length) - 1];
