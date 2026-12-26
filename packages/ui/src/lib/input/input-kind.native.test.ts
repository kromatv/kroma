import { afterEach, describe, expect, it, vi } from 'vitest';

async function inputOn(device: { isTV: boolean }) {
  vi.resetModules();
  vi.doMock('react-native', () => ({ Platform: { OS: 'ios', isTV: device.isTV } }));
  return await import('./input-kind');
}

afterEach(() => {
  vi.doUnmock('react-native');
});

describe('who drives a native device', () => {
  it('is a finger on a phone or a tablet, which pans a strip with no edge fades', async () => {
    const { fingersDrive, keyedEdges } = await inputOn({ isTV: false });

    expect([fingersDrive(), keyedEdges(true)]).toEqual([true, false]);
  });

  it('is the remote on a television, which fades the edges of a scoped strip', async () => {
    const { fingersDrive, keyedEdges } = await inputOn({ isTV: true });

    expect([fingersDrive(), keyedEdges(true), keyedEdges(false)]).toEqual([false, true, false]);
  });

  it('is never a pointer, so nothing draws controls for one', async () => {
    const { pointerControls } = await inputOn({ isTV: true });

    expect(pointerControls(true)).toBe(false);
  });
});
