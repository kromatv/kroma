// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { ItemId, ShowId } from '@kromatv/client/media';
import { ModuleId } from '@kromatv/client/modules';
import type { ActionOutcome, ContributedAction } from '@kromatv/client/ui';
import { I18nProvider } from '@kromatv/ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { useModuleEntries } from './use-module-entries.hook';

const seen = vi.hoisted(() => ({
  navigate: vi.fn(),
  toast: vi.fn(),
  run: vi.fn<(...args: unknown[]) => Promise<ActionOutcome>>(),
}));

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => seen.navigate }));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast: seen.toast,
}));

afterEach(() => {
  vi.clearAllMocks();
});

const action = (over: Partial<ContributedAction>): ContributedAction => ({
  module: ModuleId.parse('tv.kroma.notes'),
  id: 'pin',
  slot: 'title.actions',
  label: 'Pin',
  icon: 'pin',
  ...over,
});

const PIN = action({});
const SHOWS_ONLY = action({ id: 'season', label: 'Season pack', when: { kind: ['show'] } });
const EPISODES = action({ id: 'scene', label: 'Scene', slot: 'episode.actions' });
const ODD_ICON = action({ id: 'odd', label: 'Odd', icon: 'not-a-glyph' });

function entries(kind: 'movie' | 'show', localId: string | null, actions = [PIN]) {
  const runtime = createWebTestRuntime({ ui: { run: seen.run } });
  const cache = runtime.queryClient;
  cache.setQueryData(runtime.queries.userQueries.moduleActions().queryKey, { actions });
  const invalidate = vi.spyOn(cache, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={cache}>
      <WebRuntimeProvider value={runtime}>
        <I18nProvider locale="en">{children}</I18nProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>
  );
  const hook = renderHook(() => useModuleEntries(kind, localId), { wrapper });
  return { result: hook.result, runtime, invalidate };
}

async function pick(kind: 'movie' | 'show', outcome: () => Promise<ActionOutcome>) {
  seen.run.mockImplementation(outcome);
  const shown = entries(kind, 'm1');
  await waitFor(() => expect(shown.result.current).toHaveLength(1));
  act(() => shown.result.current[0]?.onSelect());
  return shown;
}

it('offers the actions of the title menu that run on this kind, in the order listed', () => {
  const { result } = entries('movie', 'm1', [PIN, SHOWS_ONLY, EPISODES, ODD_ICON]);

  expect(result.current.map(({ key, icon, label }) => ({ key, icon, label }))).toEqual([
    { key: 'module:tv.kroma.notes:pin', icon: 'pin', label: 'Pin' },
    { key: 'module:tv.kroma.notes:odd', icon: 'puzzle', label: 'Odd' },
  ]);
});

it('offers an action limited to series on a series', () => {
  const { result } = entries('show', 'sh1', [PIN, SHOWS_ONLY]);

  expect(result.current.map((entry) => entry.label)).toEqual(['Pin', 'Season pack']);
});

it('offers nothing for a title not on disk', () => {
  const { result } = entries('movie', null);

  expect(result.current).toEqual([]);
});

it('runs the action on the film and shows what the module said', async () => {
  await pick('movie', async () => ({ kind: 'notice', text: 'Pinned' }));

  expect(seen.run).toHaveBeenCalledWith(PIN, { kind: 'movie', id: ItemId.parse('m1') });
  await waitFor(() => expect(seen.toast).toHaveBeenCalledWith({ message: 'Pinned' }));
});

it('opens the page the module names', async () => {
  await pick('movie', async () => ({ kind: 'open', to: '/m/tv.kroma.notes/pins' }));

  await waitFor(() => expect(seen.navigate).toHaveBeenCalledWith({ to: '/m/tv.kroma.notes/pins' }));
});

it('reloads the series the module changed', async () => {
  const { runtime, invalidate } = await pick('show', async () => ({ kind: 'refresh' }));

  const queryKey = runtime.queries.catalogQueries.show(ShowId.parse('m1')).queryKey;
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey }));
});

it('reloads the film the module changed', async () => {
  const { runtime, invalidate } = await pick('movie', async () => ({ kind: 'refresh' }));

  const queryKey = runtime.queries.catalogQueries.item(ItemId.parse('m1')).queryKey;
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey }));
});

it('says what the server answered when the action failed', async () => {
  const refused = new KromaApiError(502, 'failed', { error: 'This feature did not answer.' });

  await pick('movie', () => Promise.reject(refused));

  await waitFor(() =>
    expect(seen.toast).toHaveBeenCalledWith({
      message: 'This feature did not answer.',
      icon: 'alert-triangle',
    }),
  );
});

it('says the server failed when nothing came back', async () => {
  await pick('movie', () => Promise.reject(new Error('offline')));

  await waitFor(() =>
    expect(seen.toast).toHaveBeenCalledWith({
      message: 'The server hit an unexpected error. Try again in a moment.',
      icon: 'alert-triangle',
    }),
  );
});
