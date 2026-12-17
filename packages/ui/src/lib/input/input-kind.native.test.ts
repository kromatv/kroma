import { afterEach, describe, expect, it, vi } from 'vitest';

async function fingersOn(device: { isTV: boolean }): Promise<boolean> {
  vi.resetModules();
  vi.doMock('react-native', () => ({ Platform: { OS: 'ios', isTV: device.isTV } }));
  const { fingersDrive } = await import('./input-kind');
  return fingersDrive();
}

afterEach(() => {
  vi.doUnmock('react-native');
});

describe('who drives a native device', () => {
  it('is a finger on a phone or a tablet', async () => {
    expect(await fingersOn({ isTV: false })).toBe(true);
  });

  it('is the remote on a television', async () => {
    expect(await fingersOn({ isTV: true })).toBe(false);
  });
});
