import type { LeagueSettings } from './settings';

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export const TIEBREAK_LABELS: Record<LeagueSettings['tiebreak'], string> = {
  head_to_head: 'Head-to-head record between the tied players, then a deciding match',
  playoff: 'A deciding match between the tied players',
  fewest_losses: 'Fewest losses, then a deciding match',
  shared: 'They share the win',
};

export const VISIBILITY_LABELS: Record<LeagueSettings['visibility'], string> = {
  always: 'Collections always; decks once each round ends',
  after_lock: 'Once each round ends',
  after_league: 'Only after the league ends',
};

/** The league's rules in plain words, for players. */
export function describeSettings(s: LeagueSettings, packTypes: { name: string }[]): string[] {
  const rounds = s.packsByRound;
  const later = rounds.length > 1 ? rounds.slice(1) : [];
  const packs =
    `Round 1: ${plural(rounds[0], 'pack')}` +
    later.map((n, i) => `, round ${i + 2}: ${n}`).join('') +
    (rounds.length > 1 ? `, and ${plural(rounds[rounds.length - 1], 'pack')} in each later round.` : ', and the same in each later round.');
  const available = packTypes.map((t) => t.name);
  return [
    `${s.minPlayers} to ${s.maxPlayers} players.`,
    ...(s.openingMode === 'master'
      ? [
          `Each round starts with ${plural(s.masterPacks, 'Master Pack')} (${s.masterSize} cards with ${plural(s.masterRares, 'guaranteed rare')}; every other card has a ${s.masterUpgrade}% chance to be a rare or mythic instead, ${s.masterMythic}% of those mythic; one copy of every card from the league’s packs). Every rare or mythic you pull from them unlocks the packs that card is in; your other packs that round can be any mix of unlocked packs.`,
          'Other packs: ' + packs.charAt(0).toLowerCase() + packs.slice(1),
        ]
      : [packs]),
    available.length ? `Pack types to choose from: ${available.join(', ')}.` : 'No packs have been chosen for this league yet.',
    s.packChoice === 'any'
      ? 'Players can pick any mix of pack types.'
      : `Players can pick at most ${plural(s.maxPerPackType, 'pack')} of each type per round.`,
    `First to ${plural(s.winsToWin, 'win')} wins the league.`,
    `${plural(s.opponentsPerRound, 'opponent')} per round, ${s.matchFormat === 'bo1' ? 'single games' : 'best of three'}.`,
    s.oddPlayers === 'bye'
      ? `With an odd number of players, someone gets a bye${s.byeIsWin ? ', which counts as a win' : ''}.`
      : 'With an odd number of players, someone plays an extra match.',
    `Decks: at least ${s.minDeckSize} cards${s.freeBasics ? ', and basic lands are free and unlimited' : ', and basic lands must come from packs'}.`,
    `If two players reach the target in the same round: ${TIEBREAK_LABELS[s.tiebreak].toLowerCase()}.`,
    s.catchUp.enabled
      ? `Catch-up: players ${plural(s.catchUp.behindBy, 'win')} or more behind the leader get ${plural(s.catchUp.packs, 'extra pack')} next round.`
      : 'No catch-up packs.',
    s.rewards.unbeatenPacks
      ? `Win every match in a round (x-0): ${plural(s.rewards.unbeatenPacks, 'extra pack')} next round.`
      : 'No extra packs for going unbeaten.',
    s.rewards.winlessCrafts
      ? `Lose every match in a round (0-x): craft ${s.rewards.winlessCrafts === 1 ? 'any rare' : `${s.rewards.winlessCrafts} rares`} from the packs you open next round.`
      : 'No crafting for going winless.',
    `Other players’ collections and decks are visible: ${VISIBILITY_LABELS[s.visibility].toLowerCase()}.`,
  ];
}
