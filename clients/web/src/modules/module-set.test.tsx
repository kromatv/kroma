import { ModuleInfo } from '@kromatv/client/modules';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { DEFAULT_LOADERS, type RemoteLoaders } from './remote-loaders';
import { useModuleRuntime, useModuleSet } from './module-set.hook';

const served = (id: string, revision: string) =>
  ModuleInfo.parse({ id, name: id, enabled: true, frontend: { revision } });

const LAST_VISIT = [served('vpn', 'a1a1a1a1'), served('notes', 'b1b1b1b1')];
const NOW = [served('vpn', 'a2a2a2a2'), served('lights', 'c1c1c1c1')];

const list = vi.fn<() => Promise<ModuleInfo[]>>();
const importRemote = vi.fn<RemoteLoaders['importRemote']>();
const onChange = vi.fn();

const imported = () => importRemote.mock.calls.map(([entry]) => entry.split('/modules/')[1]);

function openHost(known?: readonly ModuleInfo[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (known) {
    queryClient.setQueryData(['modules'], known, { updatedAt: 1 });
  }
  const web = createWebTestRuntime({ modules: { list } }, () => queryClient);
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <WebRuntimeProvider value={web}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WebRuntimeProvider>
  );
  const hook = renderHook(
    ({ listed }: { listed?: readonly ModuleInfo[] }) => {
      const runtime = useModuleRuntime();
      const refresh = useModuleSet({ runtime, listed, started: listed !== undefined, onChange });
      return { runtime, refresh };
    },
    { wrapper, initialProps: {} },
  );
  return { ...hook, queryClient };
}

async function openStarted(known?: readonly ModuleInfo[]) {
  const host = openHost(known);
  const { runtime } = host.result.current;
  await runtime.remotes.loadRuntimeRemotes(runtime.registry);
  return { ...host, registry: runtime.registry };
}

beforeEach(() => {
  list.mockReset().mockResolvedValue(NOW);
  onChange.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(DEFAULT_LOADERS, 'importRemote').mockImplementation(importRemote);
  importRemote.mockReset().mockImplementation(async (entry) => ({
    default: { id: /modules\/(\w+)/.exec(entry)?.[1] ?? '', version: '1.0.0' },
  }));
});

describe('the modules of a page', () => {
  it('are those of the last visit, before the server has answered', async () => {
    const { registry } = await openStarted(LAST_VISIT);

    expect(registry.ids()).toEqual(['vpn', 'notes']);
    expect(list).not.toHaveBeenCalled();
  });

  it('are asked of the server when none are known', async () => {
    const { registry } = await openStarted();

    expect(registry.ids()).toEqual(['vpn', 'lights']);
  });

  it('become those the server lists', async () => {
    const { queryClient, registry, rerender } = await openStarted(LAST_VISIT);
    queryClient.setQueryData(['modules'], NOW);

    rerender({ listed: NOW });

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(registry.ids()).toEqual(['vpn', 'lights']);
    expect(imported()).toEqual([
      'vpn@a1a1a1a1/remoteEntry.js',
      'notes@b1b1b1b1/remoteEntry.js',
      'vpn@a2a2a2a2/remoteEntry.js',
      'lights@c1c1c1c1/remoteEntry.js',
    ]);
  });

  it('stay as they are when the server lists the same', async () => {
    const { rerender } = await openStarted(LAST_VISIT);

    rerender({ listed: LAST_VISIT });
    await act(async () => undefined);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('are asked for once more, and no further, when one of them does not load', async () => {
    importRemote.mockRejectedValue(new Error('gone'));
    const { rerender } = await openStarted(LAST_VISIT);

    rerender({ listed: LAST_VISIT });
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    rerender({ listed: LAST_VISIT });
    await act(async () => undefined);

    expect(imported()).toHaveLength(4);
  });
});

describe('asking for the modules again', () => {
  it('reads the list from the server, whatever is known', async () => {
    const { registry, result } = await openStarted(LAST_VISIT);

    await act(() => result.current.refresh());

    expect(list).toHaveBeenCalledTimes(1);
    expect(registry.ids()).toEqual(['vpn', 'lights']);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('keeps the modules it has when the server does not answer', async () => {
    list.mockRejectedValue(new Error('offline'));
    const { registry, result } = await openStarted(LAST_VISIT);

    await act(() => result.current.refresh());

    expect(registry.ids()).toEqual(['vpn', 'notes']);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
