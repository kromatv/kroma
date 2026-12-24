// @vitest-environment jsdom
import { createRoute } from '@kromatv/client';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLostRoute } from '#web/features/playback/engine/use-lost-route.hook';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const RELAY = 'https://home.kroma.example';
const DIRECT = 'https://81.2.69.160';
const asked = vi.fn();

beforeEach(() => {
  asked.mockClear();
  vi.stubGlobal('fetch', async (url: string) => {
    asked(url);
    if (new URL(url).origin !== RELAY) {
      throw new TypeError('Failed to fetch');
    }
    return { ok: true, url, json: async () => ({ status: 'ok' }) };
  });
});
afterEach(() => vi.unstubAllGlobals());

const none = { current: null };
const some = { current: {} };

function losing(source: Parameters<typeof useLostRoute>[0]) {
  const route = createRoute(RELAY);
  route.useDirect(DIRECT);
  const runtime = createWebTestRuntime({ route });
  const reopenAt = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WebRuntimeProvider value={runtime}>{children}</WebRuntimeProvider>
  );
  renderHook(() => useLostRoute(source, reopenAt, () => 42), { wrapper });
  route.drop();
  return reopenAt;
}

describe('useLostRoute', () => {
  it('opens a stream the element plays by itself again where it stands', async () => {
    const reopenAt = losing({ hlsRef: none, shakaRef: none });

    await waitFor(() => expect(reopenAt).toHaveBeenCalledWith(42));
  });

  it('leaves alone a stream hls.js or Shaka feeds', () => {
    losing({ hlsRef: some, shakaRef: none });
    losing({ hlsRef: none, shakaRef: some });

    expect(asked).not.toHaveBeenCalled();
  });
});
