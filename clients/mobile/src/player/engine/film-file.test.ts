// @vitest-environment jsdom

import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../../modules/film-file', () => ({
  videoAt: (uri: string) => uri.replace('.kmov', '.mp4'),
}));

import {
  CLIENT,
  ITEM,
  player,
  reachReady,
  renderHook,
  resetEngineFixture,
  useFixtureEngine,
} from './engine.fixture';

beforeEach(resetEngineFixture);

it('opens a .kmov by the name iOS can read', async () => {
  renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, 'file:///docs/Heat.kmov'));
  await reachReady();

  expect(player().replaceAsync).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ uri: 'file:///docs/Heat.mp4' }),
  );
});
