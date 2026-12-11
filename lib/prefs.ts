/** A player's Customize choices, stored in profiles.prefs. Everything is checked here before use. */

export const BUTTON_COLORS = [
  { name: 'Red', hex: '#c8262b' },
  { name: 'White', hex: '#b9a46a' },
  { name: 'Blue', hex: '#1f6fd1' },
  { name: 'Black', hex: '#5b3a8c' },
  { name: 'Green', hex: '#25804f' },
  { name: 'Gold', hex: '#c9862b' },
] as const;

export const HIGHLIGHTS = [
  { name: 'Duel lime', hex: '#c6f432' },
  { name: 'Gold', hex: '#f5b82e' },
  { name: 'Ice', hex: '#5fd4ff' },
  { name: 'Ember', hex: '#ff6a3d' },
  { name: 'Violet', hex: '#b48cff' },
] as const;

export const BACKGROUNDS = [
  { id: 'nebula', name: 'Nebula' },
  { id: 'azure', name: 'Azure deep' },
  { id: 'emerald', name: 'Emerald haze' },
  { id: 'crimson', name: 'Crimson void' },
  { id: 'abyss', name: 'Abyss (dark)' },
] as const;
export type Background = (typeof BACKGROUNDS)[number]['id'];

export interface FeaturedArt {
  name: string;
  art: string;
  artist: string;
}

export interface Prefs {
  buttons: string;
  highlight: string;
  background: Background;
  /** The slow drift of the background. */
  motion: boolean;
  /** Fixed home screen art, or null for a random card each visit. */
  art: FeaturedArt | null;
}

export const DEFAULT_PREFS: Prefs = {
  buttons: BUTTON_COLORS[0].hex,
  highlight: HIGHLIGHTS[0].hex,
  background: 'nebula',
  motion: true,
  art: null,
};

const HEX = /^#[0-9a-f]{6}$/i;
const SCRYFALL = /^https:\/\/cards\.scryfall\.io\/[\w\-./?=&%]+$/;
const text = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');

export function normalizePrefs(raw: unknown): Prefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const art = r.art && typeof r.art === 'object' && typeof r.art.art === 'string' && SCRYFALL.test(r.art.art) ? r.art : null;
  return {
    buttons: typeof r.buttons === 'string' && HEX.test(r.buttons) ? r.buttons.toLowerCase() : DEFAULT_PREFS.buttons,
    highlight: typeof r.highlight === 'string' && HEX.test(r.highlight) ? r.highlight.toLowerCase() : DEFAULT_PREFS.highlight,
    background: BACKGROUNDS.some((b) => b.id === r.background) ? r.background : DEFAULT_PREFS.background,
    motion: typeof r.motion === 'boolean' ? r.motion : DEFAULT_PREFS.motion,
    art: art ? { art: art.art, name: text(art.name, 150), artist: text(art.artist, 150) } : null,
  };
}

/** Lighten (amount > 0) or darken (< 0) a #rrggbb colour. */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount)),
  );
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
}

/** CSS variables for the page from a player's prefs. */
export function prefsStyle(p: Prefs): Record<string, string> {
  return {
    '--go': p.buttons,
    '--go-hi': shade(p.buttons, 0.18),
    '--go-lo': shade(p.buttons, -0.3),
    '--hl': p.highlight,
  };
}
