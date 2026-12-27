import { describe, expect, it, vi } from 'vitest';

const device = vi.hoisted((): { app: object | null } => ({ app: null }));

vi.mock('expo', () => ({ requireOptionalNativeModule: () => device.app }));

async function ask(app: object | null) {
  device.app = app;
  vi.resetModules();
  const { takeLaunchScreen } = await import('./launch-screen');
  return takeLaunchScreen();
}

describe('the launch screen under a film', () => {
  it('is waited for on Android', async () => {
    const takeLaunchScreen = vi.fn(async () => undefined);

    await ask({ takeLaunchScreen });

    expect(takeLaunchScreen).toHaveBeenCalledOnce();
  });

  it.each([
    ['hands none over', {}],
    ['has no player', null],
  ])('is not waited for on a device that %s', async (_, app) => {
    await expect(ask(app)).resolves.toBeUndefined();
  });
});
