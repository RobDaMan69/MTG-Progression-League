import { describe, expect, it } from 'vitest';
import { matchStatus, resultText } from '../lib/matchText';

const names: Record<string, string> = { a: 'Alice', b: 'Bob' };
const name = (id: string) => names[id];
const base = { playerA: 'a', playerB: 'b', winner: null, gamesA: null, gamesB: null, reportedBy: null, confirmed: false };

describe('match text', () => {
  it('describes results from the winner’s side', () => {
    expect(resultText({ ...base, winner: 'b', gamesA: 1, gamesB: 2 }, name, true)).toBe('Bob won 2–1');
    expect(resultText({ ...base, winner: 'a', gamesA: 2, gamesB: 0 }, name, true)).toBe('Alice won 2–0');
    expect(resultText({ ...base, winner: 'a', gamesA: 1, gamesB: 0 }, name, false)).toBe('Alice won');
    expect(resultText({ ...base, gamesA: 1, gamesB: 1 }, name, true)).toBe('Draw 1–1');
  });
  it('describes byes', () => {
    expect(resultText({ ...base, playerB: null, confirmed: true }, name, false)).toBe('Bye');
    expect(resultText({ ...base, playerB: null, winner: 'a', confirmed: true }, name, false)).toBe('Bye (counts as a win)');
  });
  it('knows where a match stands', () => {
    expect(matchStatus(base)).toBe('unreported');
    expect(matchStatus({ ...base, reportedBy: 'a' })).toBe('reported');
    expect(matchStatus({ ...base, reportedBy: 'a', confirmed: true })).toBe('confirmed');
    expect(matchStatus({ ...base, playerB: null, confirmed: true })).toBe('bye');
  });
});
