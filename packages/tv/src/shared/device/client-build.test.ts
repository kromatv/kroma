import { resolveBuildInfo } from '@kromatv/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

type Mod = typeof import('./client-build');

const STAMPED = resolveBuildInfo({ commit: 'a1b2c3d', branch: 'main' }, '1.4.0');

const UNSTAMPED = resolveBuildInfo(null, 'dev');

async function launch(): Promise<Mod> {
  vi.resetModules();
  return await import('./client-build');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a build nothing stamped', () => {
  it('reads "dev" with every git field absent', async () => {
    const { buildInfo } = await launch();
    expect(buildInfo()).toEqual(UNSTAMPED);
  });

  it('still answers the compatibility check with a version', async () => {
    const { CLIENT_BUILD } = await launch();
    expect(CLIENT_BUILD.version).toBe('dev');
    expect(CLIENT_BUILD.minServerVersion).toBe('0.1.0');
  });
});

describe('a build the bundler stamped', () => {
  it('takes the whole record Vite replaced the name with', async () => {
    vi.stubGlobal('__KROMA_BUILD__', STAMPED);
    const { buildInfo, CLIENT_BUILD } = await launch();
    expect(buildInfo()).toEqual(STAMPED);
    expect(CLIENT_BUILD.version).toBe('1.4.0');
  });

  it('falls back to the version alone when that is all that was defined', async () => {
    vi.stubGlobal('__KROMA_VERSION__', '2.0.0');
    const { buildInfo } = await launch();
    expect(buildInfo()).toEqual({ ...UNSTAMPED, version: '2.0.0' });
  });

  it('ignores an empty stamp rather than reading it as a version', async () => {
    vi.stubGlobal('__KROMA_VERSION__', '');
    vi.stubGlobal('__KROMA_BUILD__', null);
    const { buildInfo } = await launch();
    expect(buildInfo()).toEqual(UNSTAMPED);
  });
});
