import { resolveBuildInfo } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';

const GB = 1024 ** 3;
const STAMPED = vi.hoisted(() => ({ version: '0.4.2' }));

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { buildInfo: STAMPED } } } }));
vi.mock('../modules/device-hardware', () => ({
  cpuCores: () => 4,
  memoryBytes: () => 2 * GB,
  freeMemoryBytes: () => GB / 2,
}));

const { buildInfo, CLIENT_BUILD } = await import('./build-info');
const { clientHardware } = await import('./hardware');
const { vlcAvailable } = await import('./lib/vlc-plane');

describe('what the native shell answers in place of the browser', () => {
  it('reads the hardware of the set from its native module', () => {
    expect(clientHardware()).toEqual({ cpuCores: 4, memoryGb: 2, memoryFreeGb: 0.5 });
  });

  it('names the build its manifest carries', () => {
    expect(buildInfo()).toEqual(resolveBuildInfo(STAMPED, 'dev'));
    expect(JSON.stringify(CLIENT_BUILD)).toContain('0.4.2');
  });

  it('has no VLC on a platform that builds none', () => {
    expect(vlcAvailable()).toBe(false);
  });
});
