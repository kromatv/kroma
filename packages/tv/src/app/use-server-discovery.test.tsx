// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useServerDiscovery } from '#tv/app/use-server-discovery.hook';

const sweep = vi.hoisted(() => vi.fn<() => Promise<string | null>>());

vi.mock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  discoverServer: sweep,
}));

const NAS = { url: 'http://nas.local', name: 'Home', lastUsedAt: 1 };
const FOUND = 'http://found.local';

const settled = () => act(() => Promise.resolve());

function searching(servers = [NAS]) {
  const addServer = vi.fn();
  const view = renderHook((list) => useServerDiscovery(list), {
    initialProps: { servers, addServer },
  });
  return { ...view, addServer };
}

beforeEach(() => {
  sweep.mockReset().mockResolvedValue(FOUND);
});

describe('looking for servers on the network', () => {
  it('starts on its own while none is known, and adopts the one it finds', async () => {
    const { result, addServer } = searching([]);
    const before = result.current.discovering;

    await settled();

    expect(before).toBe(true);
    expect(addServer).toHaveBeenCalledExactlyOnceWith(FOUND);
    expect(result.current).toMatchObject({ discovering: false, discovered: [FOUND] });
  });

  it('waits to be asked once there is a server, and only lists what it finds', async () => {
    const { result, addServer } = searching();
    const before = sweep.mock.calls.length;

    act(() => void result.current.discover());
    const during = result.current.discovering;
    await settled();

    expect(before).toBe(0);
    expect(during).toBe(true);
    expect(addServer).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ discovering: false, discovered: [FOUND] });
  });

  it('hears nothing of a search that was stopped', async () => {
    const { result } = searching();

    act(() => {
      const stop = result.current.discover();
      stop();
    });
    await settled();

    expect(result.current).toMatchObject({ discovering: false, discovered: [] });
  });

  it('starts again when the last server is forgotten', async () => {
    const { result, rerender, addServer } = searching();

    rerender({ servers: [], addServer });
    const during = result.current.discovering;
    await settled();

    expect(during).toBe(true);
    expect(addServer).toHaveBeenCalledExactlyOnceWith(FOUND);
  });
});
