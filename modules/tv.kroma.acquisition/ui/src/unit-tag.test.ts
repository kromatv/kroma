import { describe, expect, it } from 'vitest';
import { unitTag } from './unit-tag';

describe('unitTag', () => {
  it('names a season on its own', () => {
    expect(unitTag(3)).toBe('S03');
    expect(unitTag(3, null)).toBe('S03');
  });

  it('names an episode after its season', () => {
    expect(unitTag(3, 7)).toBe('S03E07');
  });

  it('names the run of episodes one file holds', () => {
    expect(unitTag(3, 7, 8)).toBe('S03E07-E08');
  });

  it.each([null, undefined, 7])('names one episode when the run ends at %s', (last) => {
    expect(unitTag(3, 7, last)).toBe('S03E07');
  });

  it('keeps the specials and an episode numbered zero', () => {
    expect(unitTag(0, 0)).toBe('S00E00');
  });

  it('never cuts a long number', () => {
    expect(unitTag(12, 104)).toBe('S12E104');
  });
});
