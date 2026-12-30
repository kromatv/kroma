import { afterEach, describe, expect, it, vi } from 'vitest';

async function turnsOn(platform: { OS: string; isTV: boolean }) {
  vi.resetModules();
  vi.doMock('react-native', () => ({ Platform: platform }));
  const { scrollersTurn } = await import('./wheel-host');
  return { x: scrollersTurn('x'), y: scrollersTurn('y') };
}

afterEach(() => {
  vi.doUnmock('react-native');
});

describe('a host whose scrollers turn with no event', () => {
  it('is a computer, both ways', async () => {
    expect(await turnsOn({ OS: 'linux', isTV: true })).toEqual({ x: true, y: true });
    expect(await turnsOn({ OS: 'macos', isTV: true })).toEqual({ x: true, y: true });
    expect(await turnsOn({ OS: 'windows', isTV: true })).toEqual({ x: true, y: true });
  });

  it('is an LG set, whose remote turns up and down', async () => {
    expect(await turnsOn({ OS: 'webos', isTV: true })).toEqual({ x: false, y: true });
  });

  it('is no other television, no browser and no phone', async () => {
    expect(await turnsOn({ OS: 'ios', isTV: true })).toEqual({ x: false, y: false });
    expect(await turnsOn({ OS: 'android', isTV: true })).toEqual({ x: false, y: false });
    expect(await turnsOn({ OS: 'tizen', isTV: true })).toEqual({ x: false, y: false });
    expect(await turnsOn({ OS: 'web', isTV: true })).toEqual({ x: false, y: false });
    expect(await turnsOn({ OS: 'android', isTV: false })).toEqual({ x: false, y: false });
  });
});
