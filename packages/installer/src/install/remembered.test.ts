import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REMEMBERED, type RememberedSet, rememberedSets, rememberSet } from './remembered';

vi.mock('node:os', () => import('../shared/home.fixture'));

const salon: RememberedSet = {
  host: '192.168.1.31',
  platform: 'tizen',
  name: 'Salon',
  model: 'UE50AU7172',
  package: 'KROMA-tizen-0.1.38.wgt',
  source: 'stable',
  installedAt: '2026-11-10T12:00:00.000Z',
};

const chambre: RememberedSet = {
  ...salon,
  host: '192.168.1.44',
  platform: 'webos',
  name: 'Chambre',
  model: 'OLED55C1',
  package: 'tv.kroma.webos_0.1.38_all.ipk',
};

beforeEach(() => {
  rmSync(dirname(REMEMBERED), { recursive: true, force: true });
});

describe('rememberSet', () => {
  it('keeps a set in a file it creates, folder included', async () => {
    await rememberSet(salon);

    expect(await rememberedSets()).toEqual([salon]);
    expect(readFileSync(REMEMBERED, 'utf8').endsWith('}\n')).toBe(true);
  });

  it('keeps every set, each at its own address', async () => {
    await rememberSet(salon);
    await rememberSet(chambre);

    expect(await rememberedSets()).toEqual([salon, chambre]);
  });

  it('keeps the options an update repeats', async () => {
    const signed = { ...salon, options: { profile: 'KROMA' } };

    await rememberSet(signed);

    expect(await rememberedSets()).toEqual([signed]);
  });

  it('replaces what an address held before', async () => {
    const newer = { ...salon, package: 'KROMA-tizen-0.1.39.wgt' };

    await rememberSet(salon);
    await rememberSet(newer);

    expect(await rememberedSets()).toEqual([newer]);
  });
});

describe('rememberedSets', () => {
  it('answers none before anything was installed', async () => {
    expect(await rememberedSets()).toEqual([]);
  });

  it.each([
    ['is not JSON', '{ televisions: '],
    ['is not a list of sets', JSON.stringify({ televisions: [{ host: 42 }] })],
    ['is far larger than a list of sets', ' '.repeat(1_000_001)],
  ])('answers none for a file that %s', async (_, text) => {
    mkdirSync(dirname(REMEMBERED));
    writeFileSync(REMEMBERED, text);

    expect(await rememberedSets()).toEqual([]);
  });
});
