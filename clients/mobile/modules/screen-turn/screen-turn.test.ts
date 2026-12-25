import { beforeEach, describe, expect, it, vi } from 'vitest';

const env: { native: { side: () => unknown } | null } = vi.hoisted(() => ({ native: null }));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => env.native,
}));

async function load() {
  vi.resetModules();
  return import('./screen-turn.ts');
}

beforeEach(() => {
  env.native = null;
});

describe('the side the system turns the screen to', () => {
  it('is any on a build without the native half', async () => {
    const { screenSide } = await load();

    expect(screenSide()).toBe('any');
  });

  it.each(['portrait', 'landscape', 'any', null])('is %s as the native half says', async (side) => {
    env.native = { side: () => side };

    const { screenSide } = await load();

    expect(screenSide()).toBe(side);
  });

  it('is none when the native half says something unknown', async () => {
    env.native = { side: () => 'upside down' };

    const { screenSide } = await load();

    expect(screenSide()).toBeNull();
  });

  it('is asked again each time, as the setting changes under the app', async () => {
    const side = vi.fn<() => string>().mockReturnValueOnce('any').mockReturnValueOnce('portrait');
    env.native = { side };
    const { screenSide } = await load();

    const told = [screenSide(), screenSide()];

    expect(told).toEqual(['any', 'portrait']);
  });
});
