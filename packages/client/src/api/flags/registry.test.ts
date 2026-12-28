import { describe, expect, it, vi } from 'vitest';
import { isFlagOn } from './registry';

const list = vi.hoisted(() => ({ watchTogether: 'released' }));

vi.mock('./flags.json', () => ({ default: list }));

const askedOf = (stage: 'released' | 'beta', said?: Record<string, boolean>) => {
  list.watchTogether = stage;
  return isFlagOn('watchTogether', said);
};

describe('a feature', () => {
  it('is what the server says of the account', () => {
    expect(askedOf('released', { watchTogether: false })).toBe(false);
    expect(askedOf('beta', { watchTogether: true })).toBe(true);
  });

  it('is on once released, on a server that does not name it', () => {
    expect(askedOf('released', {})).toBe(true);
    expect(askedOf('released')).toBe(true);
  });

  it('is off while it is being tried, on a server that does not name it', () => {
    expect(askedOf('beta', {})).toBe(false);
    expect(askedOf('beta')).toBe(false);
  });
});
