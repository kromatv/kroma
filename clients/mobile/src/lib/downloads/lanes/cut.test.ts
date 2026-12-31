import { createRoute } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it } from 'vitest';
import { disk } from './phone-disk.fixture';

const { cutFor, laneBytes } = await import('./cut');

const FAR = 'https://attic.example';
const HOME = 'http://192.168.1.20:4040';
const FILM = 1_000_000_001;

const at = (base: string) => ({ ...fakeClient({}), route: createRoute(base) });

beforeEach(() => {
  disk.free = 10 * FILM;
});

describe('cutFor', () => {
  it('gives each connection a quarter of a file that is made', async () => {
    const made = { status: 'ready', bytes: FILM } as const;

    await expect(cutFor(at(FAR), made, FILM)).resolves.toEqual({ lanes: 4, stripe: 250_000_001 });
  });

  it('gives each a block in turn of a file that is still being made', async () => {
    const written = { status: 'stream', follow: true } as const;

    await expect(cutFor(at(FAR), written, FILM)).resolves.toEqual({ lanes: 4, stripe: 4_194_304 });
  });

  it.each([
    ['that nothing keeps on the server', { status: 'stream' } as const, FILM],
    ['of unknown size', { status: 'stream', follow: true } as const, null],
    ['too small to gain anything', { status: 'ready', bytes: 9 } as const, 9],
  ])('leaves on one connection a file %s', async (_, settled, bytes) => {
    await expect(cutFor(at(FAR), settled, bytes)).resolves.toBeNull();
  });

  it('leaves a film on one connection at home', async () => {
    const made = { status: 'ready', bytes: FILM } as const;

    await expect(cutFor(at(HOME), made, FILM)).resolves.toBeNull();
  });

  it('leaves a film on one connection when the phone has no room to join it', async () => {
    disk.free = 2 * FILM;

    await expect(cutFor(at(FAR), { status: 'ready', bytes: FILM }, FILM)).resolves.toBeNull();
  });
});

describe('laneBytes', () => {
  it.each([
    [1234, [434, 400, 400]],
    [1150, [400, 400, 350]],
    [900, [300, 300, 300]],
    [42, [42, 0, 0]],
  ])('shares %d bytes among the lanes', (total, shares) => {
    const cut = { lanes: 3, stripe: 100 };

    expect([0, 1, 2].map((lane) => laneBytes(cut, lane, total))).toEqual(shares);
  });
});
