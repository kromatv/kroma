import { describe, expect, it } from 'vitest';
import { deviceFromHash, familyOf } from './download-devices.ts';

describe('deviceFromHash', () => {
  it.each([
    ['#steam-deck', 'steam-deck'],
    ['#docker', 'docker'],
    ['#serveur', 'docker'],
    ['#toaster', null],
    ['', null],
  ])('reads the device out of the address: "%s"', (hash, device) => {
    expect(deviceFromHash(hash)).toBe(device);
  });
});

describe('familyOf', () => {
  it('says what kind of thing a device is', () => {
    expect(familyOf('steam-deck')).toBe('televisions');
    expect(familyOf('source')).toBe('server');
  });
});
