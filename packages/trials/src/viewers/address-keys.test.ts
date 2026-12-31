import { expect, it } from 'vitest';
import { addressKeys, connectKeys } from './address-keys';

it('walks from key to key of the TV keyboard, and presses each', () => {
  expect(addressKeys('1a')).toEqual(['Enter', 'Down', 'Enter']);
  expect(addressKeys('30').join(' ')).toBe(`Right Right Enter ${'Right '.repeat(7)}Enter`);
  expect(addressKeys('k3')).toEqual([
    'Down',
    'Down',
    'Enter',
    'Up',
    'Up',
    'Right',
    'Right',
    'Enter',
  ]);
});

it('refuses a character the keyboard does not have', () => {
  expect(() => addressKeys('a_b')).toThrow('has no "_"');
});

it('goes from the last character to the button under the right half', () => {
  expect(connectKeys('ab9')).toEqual(['Right', 'Down', 'Down', 'Down', 'Down', 'Enter']);
  expect(connectKeys('ab:')).toEqual(['Right', 'Right', 'Down', 'Enter']);
});
