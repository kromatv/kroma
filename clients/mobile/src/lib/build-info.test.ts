import { resolveBuildInfo } from '@kromatv/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const manifest = vi.hoisted((): { expoConfig: object | null } => ({ expoConfig: null }));
vi.mock('expo-constants', () => ({ default: manifest }));

async function load(expoConfig: object | null) {
  manifest.expoConfig = expoConfig;
  const { buildInfo } = await import('./build-info');
  return buildInfo;
}

beforeEach(() => vi.resetModules());

const STAMPED = resolveBuildInfo({ commit: 'a1b2c3d' }, '0.1.35');

describe('buildInfo', () => {
  it.each([
    ['reads what the manifest carries', { version: '0', extra: { buildInfo: STAMPED } }, STAMPED],
    ['falls back to the version', { version: '0.1.34' }, resolveBuildInfo(null, '0.1.34')],
    ['loads without a manifest', null, resolveBuildInfo(null, '')],
  ])('%s', async (_, expoConfig, expected) => {
    expect(await load(expoConfig)).toEqual(expected);
  });
});
