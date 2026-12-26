import { createKromaClient } from '@kromatv/client';
import { type EngineContribution, ModuleId, type ModuleInfo } from '@kromatv/client/modules';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AdminHostProvider } from './context';
import { useEnabledEngines, useModuleEnabled } from './engines.hook';

const { renderHook } = createInputTestHost();

function wrapper(modules: ModuleInfo[] | (() => Promise<ModuleInfo[]>)) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const client = createKromaClient({ baseUrl: 'http://kroma.test' });
  vi.spyOn(client.modules, 'list').mockImplementation(
    typeof modules === 'function' ? modules : async () => modules,
  );
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AdminHostProvider value={{ client, user: null, apiBase: '' }}>{children}</AdminHostProvider>
    </QueryClientProvider>
  );
}

const mod = ({ id, ...over }: Partial<Omit<ModuleInfo, 'id'>> & { id: string }): ModuleInfo => ({
  id: ModuleId.parse(id),
  name: id,
  enabled: true,
  contributes: [],
  ...over,
});

const answers = (point: string, over: Partial<EngineContribution> = {}): EngineContribution => ({
  point,
  id: point.split('/').pop(),
  fields: [{ key: 'url', label: 'field.url', type: 'string' }],
  ...over,
});

const never = () => new Promise<ModuleInfo[]>(() => {});

describe('useEnabledEngines', () => {
  it('offers an enabled module that answers the point', async () => {
    const { result } = renderHook(() => useEnabledEngines('tv.kroma.torrents/client'), {
      wrapper: wrapper([
        mod({ id: 'transmission', contributes: [answers('tv.kroma.torrents/client')] }),
      ]),
    });
    await waitFor(() => expect(result.current).toHaveLength(1));
    expect(result.current[0]?.point).toBe('tv.kroma.torrents/client');
  });

  it('drops a disabled module, so its add-flow disappears from the page', async () => {
    const { result } = renderHook(() => useEnabledEngines('tv.kroma.torrents/client'), {
      wrapper: wrapper([
        mod({ id: 'off', enabled: false, contributes: [answers('tv.kroma.torrents/client')] }),
        mod({ id: 'bare', contributes: undefined }),
        mod({ id: 'on', contributes: [answers('tv.kroma.torrents/client')] }),
      ]),
    });
    await waitFor(() => expect(result.current).toHaveLength(1));
  });

  it('ignores contributions to another point', async () => {
    const { result } = renderHook(() => useEnabledEngines('tv.kroma.indexer/engine'), {
      wrapper: wrapper([mod({ id: 'a', contributes: [answers('tv.kroma.torrents/client')] })]),
    });
    await waitFor(() => expect(result.current).toHaveLength(0));
  });

  it('skips a contribution with nothing to add', async () => {
    const { result } = renderHook(() => useEnabledEngines('tv.kroma.torrents/client'), {
      wrapper: wrapper([
        mod({ id: 'rqbit', contributes: [answers('tv.kroma.torrents/client', { fields: [] })] }),
      ]),
    });
    await waitFor(() => expect(result.current).toHaveLength(0));
  });

  it('accepts a custom flow in place of a field form', async () => {
    const { result } = renderHook(() => useEnabledEngines('tv.kroma.indexer/engine'), {
      wrapper: wrapper([
        mod({
          id: 'cardigann',
          contributes: [answers('tv.kroma.indexer/engine', { fields: [], flow: 'cardigann' })],
        }),
      ]),
    });
    await waitFor(() => expect(result.current).toHaveLength(1));
  });

  it('gathers every contributor to the point across modules', async () => {
    const { result } = renderHook(() => useEnabledEngines('tv.kroma.torrents/client'), {
      wrapper: wrapper([
        mod({ id: 'a', contributes: [answers('tv.kroma.torrents/client')] }),
        mod({
          id: 'b',
          contributes: [answers('tv.kroma.torrents/client'), answers('tv.kroma.indexer/engine')],
        }),
      ]),
    });
    await waitFor(() => expect(result.current).toHaveLength(2));
  });

  it('is empty rather than throwing before the module list arrives', () => {
    const { result } = renderHook(() => useEnabledEngines('tv.kroma.torrents/client'), {
      wrapper: wrapper(never),
    });
    expect(result.current).toEqual([]);
  });
});

describe('useModuleEnabled', () => {
  it('reports a module that is on', async () => {
    const { result } = renderHook(() => useModuleEnabled('torrents'), {
      wrapper: wrapper([mod({ id: 'torrents' })]),
    });
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('reports a module that is off', async () => {
    const { result } = renderHook(() => useModuleEnabled('torrents'), {
      wrapper: wrapper([mod({ id: 'torrents', enabled: false })]),
    });
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('assumes enabled while the list is still loading', () => {
    const { result } = renderHook(() => useModuleEnabled('torrents'), {
      wrapper: wrapper(never),
    });
    expect(result.current).toBe(true);
  });

  it('assumes enabled for a module it has never heard of', async () => {
    const { result } = renderHook(() => useModuleEnabled('unknown'), {
      wrapper: wrapper([mod({ id: 'torrents' })]),
    });
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('treats a module with no explicit flag as enabled', async () => {
    const { result } = renderHook(() => useModuleEnabled('torrents'), {
      wrapper: wrapper([mod({ id: 'torrents', enabled: undefined })]),
    });
    await waitFor(() => expect(result.current).toBe(true));
  });
});
