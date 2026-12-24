import { expect, it, vi } from 'vitest';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { routerAt } from './-route-router.fixture';
import { Route } from './_app._player';

it('opens the player with a session, since a video element cannot wait for one', async () => {
  const ensureSession = vi.fn(async () => undefined);
  const runtime = { ...createWebTestRuntime({}), ensureSession };

  await routerAt(Route, { path: '/watch', at: '/watch' }, runtime);

  expect(ensureSession).toHaveBeenCalledTimes(1);
});
