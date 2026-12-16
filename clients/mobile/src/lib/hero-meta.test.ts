import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { heroFacts, heroRuntime } from './hero-meta';

const t: Translate = (key: string, vars?: Record<string, unknown>) =>
  `${key}(${Object.values(vars ?? {}).join(',')})`;

describe('the meta line of a title page', () => {
  it('joins the facts the catalogue knows on one line', () => {
    expect(heroFacts([2024, '2h46'])).toBe('2024 · 2h46');
  });

  it('leaves out a fact with no value', () => {
    expect(heroFacts([null, '', 2001, undefined, 0, 'Drama'])).toBe('2001 · Drama');
  });

  it('is empty for a title the catalogue knows nothing about', () => {
    expect(heroFacts([null, undefined])).toBe('');
  });
});

describe('the length of a film on its page', () => {
  it('reads the length of its file', () => {
    expect(heroRuntime(t, 9_960_000, 120)).toBe('format.runtimeHours(2,46)');
  });

  it('falls back to the runtime the provider gave for a file under a minute', () => {
    expect(heroRuntime(t, 12_000, 166)).toBe('format.runtimeHours(2,46)');
  });

  it('says nothing when neither the file nor the provider knows a length', () => {
    expect(heroRuntime(t, 12_000, null)).toBe('');
    expect(heroRuntime(t, undefined, 0)).toBe('');
  });
});
