// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TvEngine } from '#tv/shared/playback/engine';
import { StubEngine } from '#tv/shared/playback/stub-engine.fixture';
import { useLostRoute } from './use-lost-route.hook';

const DIRECT = 'https://81.2.69.160';
const asked = vi.fn();

beforeEach(() => {
  asked.mockClear();
  vi.stubGlobal('fetch', async (url: string) => {
    asked(url);
    if (url.startsWith(DIRECT)) {
      throw new TypeError('Failed to fetch');
    }
    return { ok: true, url, json: async () => ({ status: 'ok' }) };
  });
});
afterEach(() => vi.unstubAllGlobals());

type Watched = Pick<TvEngine, 'followsRoute'> & { isActive?: boolean };

function losing({ isActive = true, followsRoute }: Watched = {}) {
  const engine = new StubEngine();
  engine.at = 265;
  const restart = vi.spyOn(engine, 'restart');
  const client = fakeClient();
  client.route.useDirect(DIRECT);
  const engineRef = { current: Object.assign(engine, { followsRoute }) };
  renderHook(() => useLostRoute({ client, engineRef, isActive }));
  client.route.drop();
  return restart;
}

describe('useLostRoute', () => {
  it('restarts an engine that holds on to its address where it stands', async () => {
    const restart = losing();

    await waitFor(() => expect(restart).toHaveBeenCalledWith(265));
  });

  it('leaves alone an engine that moves by itself', () => {
    losing({ followsRoute: () => true });

    expect(asked).not.toHaveBeenCalled();
  });

  it('waits in peace for an engine that is not built yet', async () => {
    const client = fakeClient();
    client.route.useDirect(DIRECT);
    renderHook(() => useLostRoute({ client, engineRef: { current: null }, isActive: true }));

    client.route.drop();

    await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(2));
    await new Promise((wake) => setTimeout(wake));
  });

  it('watches nothing once the title has failed', () => {
    losing({ isActive: false });

    expect(asked).not.toHaveBeenCalled();
  });
});
