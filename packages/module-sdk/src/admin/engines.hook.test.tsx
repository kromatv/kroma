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

const CLIENT = 'tv.kroma.torrents/client';
const ENGINE = 'tv.kroma.indexer/engine';

describe('useEnabledEngines', () => {
  it.each<[string, string, ModuleInfo[], string[]]>([
    [
      'offers an enabled module that answers the point, never a disabled one',
      CLIENT,
      [
        mod({ id: 'off', enabled: false, contributes: [answers(CLIENT)] }),
        mod({ id: 'bare', contributes: undefined }),
        mod({ id: 'on', contributes: [answers(CLIENT)] }),
      ],
      [CLIENT],
    ],
    [
      'gathers every contributor to the point, and ignores what they add to another',
      CLIENT,
      [
        mod({ id: 'a', contributes: [answers(CLIENT)] }),
        mod({ id: 'b', contributes: [answers(CLIENT), answers(ENGINE)] }),
      ],
      [CLIENT, CLIENT],
    ],
    [
      'accepts a custom flow in place of a field form, and skips what has nothing to add',
      ENGINE,
      [
        mod({ id: 'cardigann', contributes: [answers(ENGINE, { fields: [], flow: 'card' })] }),
        mod({ id: 'empty', contributes: [answers(ENGINE, { fields: [] })] }),
      ],
      [ENGINE],
    ],
  ])('%s', async (...[, point, modules, offered]) => {
    const { result } = renderHook(() => useEnabledEngines(point), { wrapper: wrapper(modules) });

    await waitFor(() => expect(result.current.map((one) => one.point)).toEqual(offered));
  });

  it('is empty rather than throwing before the module list arrives', () => {
    const { result } = renderHook(() => useEnabledEngines(CLIENT), { wrapper: wrapper(never) });

    expect(result.current).toEqual([]);
  });
});

describe('useModuleEnabled', () => {
  it.each([
    ['reports a module that is on', { enabled: true }, true],
    ['reports a module that is off', { enabled: false }, false],
    ['takes a module with no explicit flag as enabled', { enabled: undefined }, true],
    ['assumes enabled for a module it has never heard of', { id: 'other' }, true],
  ])('%s', async (_, over, enabled) => {
    const listed = wrapper([mod({ id: 'torrents', ...over })]);

    const { result } = renderHook(() => useModuleEnabled('torrents'), { wrapper: listed });

    await waitFor(() => expect(result.current).toBe(enabled));
  });

  it('assumes enabled while the list is still loading', () => {
    const { result } = renderHook(() => useModuleEnabled('torrents'), { wrapper: wrapper(never) });

    expect(result.current).toBe(true);
  });
});
