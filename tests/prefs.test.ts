import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, normalizePrefs, shade } from '@/lib/prefs';

describe('normalizePrefs', () => {
  it('fills in defaults', () => {
    expect(normalizePrefs(undefined)).toEqual(DEFAULT_PREFS);
    expect(normalizePrefs('x')).toEqual(DEFAULT_PREFS);
  });
  it('keeps good values', () => {
    const p = normalizePrefs({ buttons: '#1F6FD1', highlight: '#5fd4ff', background: 'emerald', motion: false,
      art: { art: 'https://cards.scryfall.io/art_crop/front/a/b/ab.jpg?1', name: 'Shivan Dragon', artist: 'Melissa Benson' } });
    expect(p).toEqual({ buttons: '#1f6fd1', highlight: '#5fd4ff', background: 'emerald', motion: false,
      art: { art: 'https://cards.scryfall.io/art_crop/front/a/b/ab.jpg?1', name: 'Shivan Dragon', artist: 'Melissa Benson' } });
  });
  it('drops anything unsafe', () => {
    const p = normalizePrefs({ buttons: 'red;}body{display:none', highlight: 'url(x)', background: 'disco',
      art: { art: 'https://evil.example/x.jpg', name: 'x', artist: 'y' } });
    expect(p).toEqual(DEFAULT_PREFS);
    expect(normalizePrefs({ art: { art: 'https://cards.scryfall.io/a.jpg)"' } }).art).toBeNull();
  });
});

describe('shade', () => {
  it('lightens and darkens', () => {
    expect(shade('#000000', 0.5)).toBe('#808080');
    expect(shade('#ffffff', -0.5)).toBe('#808080');
    expect(shade('#c8262b', 0)).toBe('#c8262b');
  });
});
