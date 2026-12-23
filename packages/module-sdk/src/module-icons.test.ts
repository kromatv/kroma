import type { IconName } from '@kromatv/ui/kit';
import { describe, expect, it } from 'vitest';
import { resolveModuleIcon } from './module-icons';

const none = (_name: string): _name is IconName => false;

describe('resolveModuleIcon', () => {
  it('takes any glyph the kit draws, by its name', () => {
    expect(resolveModuleIcon('movie')).toBe('movie');
    expect(resolveModuleIcon('notebook')).toBe('notebook');
  });

  it('takes the short names for the glyphs they stand for', () => {
    expect(resolveModuleIcon('tv')).toBe('device-tv');
    expect(resolveModuleIcon('chart')).toBe('chart-bar');
    expect(resolveModuleIcon('stats')).toBe('chart-bar');
  });

  it('falls back to the apps icon for an unknown, empty or missing name', () => {
    expect(resolveModuleIcon('does-not-exist')).toBe('apps');
    expect(resolveModuleIcon('constructor')).toBe('apps');
    expect(resolveModuleIcon('')).toBe('apps');
    expect(resolveModuleIcon(undefined)).toBe('apps');
  });

  it('asks the client which names it draws when the client says so', () => {
    expect(resolveModuleIcon('movie', none)).toBe('apps');
    expect(resolveModuleIcon('tv', none)).toBe('device-tv');
  });
});
