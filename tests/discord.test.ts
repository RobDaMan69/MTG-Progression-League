import { describe, expect, it } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { itemMessage, matchList, parseButton, reportButtons, type BotItem, type BotMatch } from '@/lib/discordMessages';
import { discordSigned } from '@/lib/discordVerify';

const SITE = 'https://example.test';
const match = (over: Partial<BotMatch> = {}): BotMatch => ({
  id: '11111111-2222-3333-4444-555555555555',
  league: 'Friday',
  leagueId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  round: 2,
  bo3: false,
  opponent: 'Bob',
  reportedByMe: false,
  reportedByThem: false,
  confirmed: false,
  result: null,
  mine: null,
  theirs: null,
  ...over,
});
const item = (over: Partial<BotItem>): BotItem => ({
  id: 1,
  kind: 'round_start',
  discord: '123',
  name: 'Ann',
  leagueId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  league: 'Friday',
  round: 2,
  packs: 4,
  bonus: 1,
  crafts: 0,
  matches: null,
  matchId: null,
  ...over,
});

describe('Discord messages', () => {
  it('round start names the packs and the extra pack', () => {
    const m = itemMessage(item({}), SITE)!;
    expect(m.content).toContain('Round 2');
    expect(m.content).toContain('4 packs');
    expect(m.content).toContain('+1 extra pack');
    expect((m.components[0].components[0] as any).url).toBe(`${SITE}/leagues/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee/open`);
  });
  it('reminder links to the deck', () => {
    const m = itemMessage(item({ kind: 'reminder' }), SITE)!;
    expect(m.content).toContain("isn't locked");
    expect((m.components[0].components[0] as any).url).toContain('/deck');
  });
  it('pairings list opponents with report buttons', () => {
    const m = itemMessage(item({ kind: 'pairings', matches: [match(), match({ opponent: 'Cy', id: '11111111-2222-3333-4444-666666666666' })] }), SITE)!;
    expect(m.content).toContain('vs **Bob**');
    expect(m.content).toContain('vs **Cy**');
    expect(m.components).toHaveLength(3); // two matches + the link row
    expect(m.components[0].components.map((b) => b.label)).toEqual(['Won', 'Lost', 'Draw']);
  });
  it('best of three asks for the game score', () => {
    expect(reportButtons(match({ bo3: true })).map((b) => b.label)).toEqual(['Won 2-0', 'Won 2-1', 'Lost 1-2', 'Lost 0-2', 'Draw 1-1']);
  });
  it('never more than five rows', () => {
    const many = Array.from({ length: 7 }, (_, i) => match({ id: `11111111-2222-3333-4444-${String(i).padStart(12, '0')}` }));
    const m = matchList(many, SITE, 'x');
    expect(m.components.length).toBeLessThanOrEqual(5);
    expect(m.content).toContain('other 3 on the site');
  });
  it('confirm asks the opponent with a button', () => {
    const m = itemMessage(
      item({ kind: 'confirm', matchId: match().id, matches: [match({ reportedByThem: true, result: 'loss' })] }),
      SITE,
    )!;
    expect(m.content).toContain('**Bob** reported');
    expect(m.content).toContain('you **lost**');
    expect((m.components[0].components[0] as any).custom_id).toBe(`c:${match().id}`);
  });
  it('confirm is skipped once it no longer applies', () => {
    expect(itemMessage(item({ kind: 'confirm', matchId: match().id, matches: [match({ confirmed: true })] }), SITE)).toBeNull();
  });
  it('reads buttons back', () => {
    const [won] = reportButtons(match({ bo3: true }));
    expect(parseButton((won as any).custom_id)).toEqual({ kind: 'report', match: match().id, outcome: 'win', mine: 2, theirs: 0 });
    expect(parseButton(`r:${match().id}:draw::`)).toEqual({ kind: 'report', match: match().id, outcome: 'draw', mine: null, theirs: null });
    expect(parseButton(`c:${match().id}`)).toEqual({ kind: 'confirm', match: match().id });
    expect(parseButton('r:nope:win')).toBeNull();
    expect(parseButton(`r:${match().id}:steal`)).toBeNull();
  });
});

describe('Discord signatures', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const hex = (publicKey.export({ format: 'der', type: 'spki' }) as Buffer).subarray(12).toString('hex');
  const body = '{"type":1}';
  const time = '1700000000';
  const sig = sign(null, Buffer.from(time + body), privateKey).toString('hex');
  it('accepts a real signature', () => expect(discordSigned(hex, body, sig, time)).toBe(true));
  it('rejects a changed body or time', () => {
    expect(discordSigned(hex, '{"type":2}', sig, time)).toBe(false);
    expect(discordSigned(hex, body, sig, '1700000001')).toBe(false);
  });
  it('rejects junk', () => {
    expect(discordSigned(undefined, body, sig, time)).toBe(false);
    expect(discordSigned(hex, body, null, time)).toBe(false);
    expect(discordSigned(hex, body, 'zz', time)).toBe(false);
  });
});
