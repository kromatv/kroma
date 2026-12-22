import { describe, expect, it } from 'vitest';
import { serverEntries } from './server-entries';

const NAS = 'http://nas:4040';
const HOME = 'https://home.example.net';

describe('serverEntries', () => {
  it('lists the servers found nearby, then the saved ones that were not', () => {
    const saved = [
      { url: HOME, name: 'Home' },
      { url: NAS, name: 'Salon' },
    ];

    expect(serverEntries([`${NAS}/`], saved).map((entry) => entry.url)).toEqual([NAS, HOME]);
  });

  it('is new only when it was never saved', () => {
    const entries = serverEntries([NAS, HOME], [{ url: HOME, name: null }]);

    expect(entries.map((entry) => entry.isNew)).toEqual([true, false]);
  });

  it('keeps the name it was saved under', () => {
    expect(serverEntries([], [{ url: NAS, name: 'Salon' }])).toEqual([
      {
        url: NAS,
        savedName: 'Salon',
        fallbackName: 'Salon',
        address: 'nas · port 4040',
        isNew: false,
      },
    ]);
  });

  it('goes by its host without a name', () => {
    expect(serverEntries([HOME], [])).toEqual([
      {
        url: HOME,
        savedName: null,
        fallbackName: 'home.example.net',
        address: 'home.example.net',
        isNew: true,
      },
    ]);
  });

  it('goes by the address itself when that is no URL', () => {
    expect(serverEntries(['nas'], [])).toMatchObject([{ fallbackName: 'nas', address: 'nas' }]);
  });
});
