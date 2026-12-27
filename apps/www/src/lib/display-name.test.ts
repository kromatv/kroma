import { describe, expect, it } from 'vitest';
import { displayName } from './display-name';

describe('displayName', () => {
  it('names a code it recognises', () => {
    expect(displayName('region', 'en')('CH')).toBe('Switzerland');
    expect(displayName('language', 'en')('fr-ch')).toBe('Swiss French');
  });

  it.each([
    ['language', 'aa-bb-cc-dd'],
    ['language', 'constructor'],
    ['region', 'Everything else'],
    ['region', ''],
    ['region', 'QX'],
  ] as const)('falls back to the code on a %s it cannot name: %s', (kind, code) => {
    expect(displayName(kind, 'en')(code)).toBe(code);
  });
});
