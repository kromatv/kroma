import { resolveBuildInfo } from '@kromatv/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const expoConfig = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));
vi.mock('expo-constants', () => ({
  default: {
    get expoConfig() {
      return expoConfig.value;
    },
  },
}));

async function metro(config: Record<string, unknown> | null) {
  expoConfig.value = config;
  vi.resetModules();
  return await import('./build-info');
}

async function vite(defined?: unknown) {
  vi.stubGlobal('__KROMA_BUILD__', defined);
  vi.resetModules();
  return await import('./build-info.web');
}

const STAMPED = resolveBuildInfo({ commit: 'a1b2c3d', branch: 'main' }, '0.1.36');

const EMPTY = resolveBuildInfo(null, '');

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe('the Metro half', () => {
  it('reads the identity out of the manifest', async () => {
    const { BUILD } = await metro({ version: '0.1.36', extra: { buildInfo: STAMPED } });
    expect(BUILD).toEqual(STAMPED);
  });

  it('falls back to expo.version, which every manifest has', async () => {
    const { BUILD } = await metro({ version: '0.1.35' });
    expect(BUILD.version).toBe('0.1.35');
  });

  it('degrades to nothing when there is no manifest at all', async () => {
    const { BUILD } = await metro(null);
    expect(BUILD).toEqual(EMPTY);
  });
});

describe('the Vite half', () => {
  it('takes the object the define replaced', async () => {
    const { BUILD } = await vite(STAMPED);
    expect(BUILD).toEqual(STAMPED);
  });

  it('degrades when the define never ran', async () => {
    const { BUILD } = await vite(undefined);
    expect(BUILD).toEqual(EMPTY);
  });

  it.each(['nonsense', null])('degrades on a define of %j', async (defined) => {
    const { BUILD } = await vite(defined);
    expect(BUILD).toEqual(EMPTY);
  });
});
