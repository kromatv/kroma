import { expect, it } from 'vitest';
import { lgStoreVersion } from './stamp-lg-store';

it.each([
  ['0.1.41', '1.1.41'],
  ['1.0.0', '2.0.0'],
  ['1.0.1', '2.0.1'],
  ['1.1.0', '2.1.0'],
  ['1.2.0-rc1', '2.2.0'],
])('sends KROMA %s to LG as %s', (version, expected) => {
  expect(lgStoreVersion(version)).toBe(expected);
});

it.each(['dev', '', '1.0', '255.0.0', '256.0.0'])('has no LG number for %j', (version) => {
  expect(lgStoreVersion(version)).toBeNull();
});
