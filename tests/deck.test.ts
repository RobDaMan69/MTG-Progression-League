import { describe, expect, it } from 'vitest';
import { deckProblems, deckSize, deckText, groupOf } from '../lib/deck';

const rules = { minDeckSize: 40, freeBasics: true };

describe('deckProblems', () => {
  it('accepts a legal deck', () => {
    expect(deckProblems({ 'Lightning Bolt': 2, Mountain: 38 }, { 'Lightning Bolt': 2 }, rules)).toEqual([]);
  });

  it('needs the minimum size', () => {
    expect(deckProblems({ Mountain: 39 }, {}, rules)).toEqual(['Your deck has 39 cards. It needs at least 40.']);
  });

  it('caps copies at what was pulled', () => {
    expect(deckProblems({ 'Lightning Bolt': 3, Mountain: 37 }, { 'Lightning Bolt': 2 }, rules)).toEqual([
      '3 copies of Lightning Bolt, but you pulled 2.',
    ]);
    expect(deckProblems({ 'Sol Ring': 1, Island: 39 }, {}, rules)).toEqual(['You haven’t pulled Sol Ring.']);
  });

  it('counts basics against pulls when they aren’t free', () => {
    expect(deckProblems({ Island: 40 }, { Island: 10 }, { ...rules, freeBasics: false })).toEqual([
      '40 copies of Island, but you pulled 10.',
    ]);
  });
});

describe('deck lists', () => {
  it('counts and exports', () => {
    const d = { 'Serra Angel': 1, Plains: 17, 'Ancestral Recall': 0 };
    expect(deckSize(d)).toBe(18);
    expect(deckText(d)).toBe('17 Plains\n1 Serra Angel');
  });

  it('groups by type', () => {
    expect(groupOf('Legendary Creature — Wizard')).toBe('Creatures');
    expect(groupOf('Artifact Creature — Golem')).toBe('Creatures');
    expect(groupOf('Basic Land — Island')).toBe('Lands');
    expect(groupOf('Land Creature — Forest Dryad')).toBe('Creatures');
    expect(groupOf('Instant')).toBe('Instants and sorceries');
    expect(groupOf('Creature — Elf Artificer // Sorcery')).toBe('Creatures');
    expect(groupOf('Enchantment — Aura')).toBe('Artifacts and enchantments');
    expect(groupOf('Legendary Planeswalker — Jace')).toBe('Planeswalkers');
    expect(groupOf('')).toBe('Other');
  });
});
