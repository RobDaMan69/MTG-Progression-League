import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings, packsForRound, settingsProblems } from '../lib/settings';

describe('normalizeSettings', () => {
  it('drops settings that no longer exist', () => {
    expect(normalizeSettings({ disabledPackTypes: ['x'] })).toEqual(DEFAULT_SETTINGS);
  });

  it('fills in defaults from nothing', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({})).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('junk')).toEqual(DEFAULT_SETTINGS);
  });

  it('uses the brief’s defaults', () => {
    const d = normalizeSettings({});
    expect(d.winsToWin).toBe(10);
    expect(d.opponentsPerRound).toBe(3);
    expect(d.minDeckSize).toBe(40);
    expect(d.visibility).toBe('after_lock');
  });

  it('keeps valid values and clamps or replaces bad ones', () => {
    const s = normalizeSettings({
      winsToWin: '7', maxPlayers: 9999, minPlayers: -3, opponentsPerRound: 2.6,
      matchFormat: 'bo3', tiebreak: 'coin flip', freeBasics: 'yes',
      packsByRound: [5, '4', -1, 'x'], catchUp: { enabled: true, packs: 2 },
    });
    expect(s.winsToWin).toBe(7);
    expect(s.maxPlayers).toBe(64);
    expect(s.minPlayers).toBe(2);
    expect(s.opponentsPerRound).toBe(3);
    expect(s.matchFormat).toBe('bo3');
    expect(s.tiebreak).toBe(DEFAULT_SETTINGS.tiebreak);
    expect(s.freeBasics).toBe(true);
    expect(s.packsByRound).toEqual([5, 4, 0, 0]);
    expect(s.catchUp).toEqual({ enabled: true, behindBy: 3, packs: 2 });
    expect(normalizeSettings({}).rewards).toEqual({ unbeatenPacks: 1, winlessCrafts: 1 });
    expect(normalizeSettings({})).toMatchObject({ openingMode: 'master', masterPacks: 3, packsByRound: [3] });
    expect(normalizeSettings({ openingMode: 'free' }).openingMode).toBe('free');
    expect(normalizeSettings({ openingMode: 'master', masterPacks: 0 })).toMatchObject({ openingMode: 'master', masterPacks: 1 });
    expect(normalizeSettings({ rewards: { unbeatenPacks: 9, winlessCrafts: 0 } }).rewards).toEqual({ unbeatenPacks: 5, winlessCrafts: 0 });
    expect(normalizeSettings({})).toMatchObject({ masterSize: 10, masterRares: 1, masterUpgrade: 7, masterMythic: 30, masterPower: true, masterPowerOdds: 300 });
    expect(normalizeSettings({ masterPower: false, masterPowerOdds: 1 })).toMatchObject({ masterPower: false, masterPowerOdds: 2 });
    expect(normalizeSettings({ masterUpgrade: 150, masterMythic: -5 })).toMatchObject({ masterUpgrade: 100, masterMythic: 0 });
    expect(normalizeSettings({ masterSize: 99, masterRares: 0 })).toMatchObject({ masterSize: 30, masterRares: 1 });
    expect(settingsProblems(normalizeSettings({ masterSize: 2, masterRares: 3 }))).toContain('A Master Pack can’t guarantee more rares than it has cards.');
  });
});

describe('settingsProblems', () => {
  it('accepts the defaults', () => expect(settingsProblems(DEFAULT_SETTINGS)).toEqual([]));

  it('catches impossible combinations', () => {
    const s = { ...DEFAULT_SETTINGS, openingMode: 'free' as const, minPlayers: 6, maxPlayers: 4, opponentsPerRound: 5, packsByRound: [0] };
    expect(settingsProblems(s, 5)).toHaveLength(4);
  });
});

describe('packsForRound', () => {
  it('repeats the last number for later rounds', () => {
    const s = { ...DEFAULT_SETTINGS, packsByRound: [6, 3, 2] };
    expect([1, 2, 3, 4, 10].map((r) => packsForRound(s, r))).toEqual([6, 3, 2, 2, 2]);
  });
});
