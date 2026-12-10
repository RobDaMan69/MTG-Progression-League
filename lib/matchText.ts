/** Plain-language match descriptions, shared by server pages and client forms. */
export interface MatchLike {
  playerA: string;
  playerB: string | null;
  winner: string | null;
  gamesA: number | null;
  gamesB: number | null;
  reportedBy: string | null;
  confirmed: boolean;
}

/** "Alice won 2–1", "Draw 1–1", "Bye", from a match's stored result. */
export function resultText(m: MatchLike, name: (id: string) => string, bo3: boolean): string {
  if (!m.playerB) return m.winner ? 'Bye (counts as a win)' : 'Bye';
  const score = bo3 && m.gamesA !== null && m.gamesB !== null ? scoreFor(m) : '';
  if (!m.winner) return `Draw${score}`;
  return `${name(m.winner)} won${score}`;
}

function scoreFor(m: MatchLike) {
  const [w, l] = m.winner === m.playerB ? [m.gamesB!, m.gamesA!] : [m.gamesA!, m.gamesB!];
  return ` ${w}–${l}`;
}

/** Where a match stands: 'bye', 'unreported', 'reported' or 'confirmed'. */
export function matchStatus(m: MatchLike) {
  if (!m.playerB) return 'bye';
  if (m.confirmed) return 'confirmed';
  return m.reportedBy ? 'reported' : 'unreported';
}
