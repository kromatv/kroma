// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { ModuleId } from '@kromatv/client/modules';
import type { ActionOutcome, ContributedAction } from '@kromatv/client/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  actions: vi.fn<() => Promise<{ actions: ContributedAction[] }>>(),
  run: vi.fn<(...args: unknown[]) => Promise<ActionOutcome>>(),
}));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      ui: { actions: () => ({ queryKey: ['ui', 'actions'], queryFn: () => server.actions() }) },
      media: {
        item: (id: string) => ({ queryKey: ['media', 'item', id] }),
        show: (id: string) => ({ queryKey: ['media', 'show', id] }),
      },
    },
    ui: { run: server.run },
  }),
}));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, string>) =>
    vars ? `${key} ${Object.values(vars).join(' ')}` : key,
}));

const { useModuleEntries } = await import('./module-entries.hook');

const PIN: ContributedAction = {
  module: ModuleId.parse('tv.kroma.notes'),
  id: 'pin',
  slot: 'title.actions',
  label: 'Pin',
  icon: 'pin',
};
const SCENE: ContributedAction = { ...PIN, id: 'scene', label: 'Scene', slot: 'episode.actions' };

function mount(kind: 'movie' | 'show' | 'episode', id = 'sh1') {
  const queries = new QueryClient();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  const asked = vi.spyOn(queries, 'invalidateQueries');
  const { result } = renderHook(() => useModuleEntries(kind, id), { wrapper });
  return { result, asked };
}

async function pick(outcome: () => Promise<ActionOutcome>) {
  server.run.mockImplementation(outcome);
  const shown = mount('show');
  await waitFor(() => expect(shown.result.current).toHaveLength(1));
  act(() => shown.result.current[0]?.onSelect());
  return shown;
}

const alert = vi.spyOn(Alert, 'alert');

beforeEach(() => {
  server.actions.mockResolvedValue({ actions: [PIN, SCENE] });
});

afterEach(() => {
  vi.clearAllMocks();
});

it('offers a series the actions of the title menu once the list lands', async () => {
  const { result } = mount('show');

  await waitFor(() => expect(result.current.map((entry) => entry.label)).toEqual(['Pin']));
});

it('offers an episode the actions of the episode menu', async () => {
  const { result } = mount('episode', 'e1');

  await waitFor(() => expect(result.current.map((entry) => entry.label)).toEqual(['Scene']));
});

it('shows what the module said', async () => {
  await pick(async () => ({ kind: 'notice', text: 'Pinned' }));

  await waitFor(() => expect(alert).toHaveBeenCalledWith('Pinned'));
});

it('says the action is done when it asks for a page only the web app has', async () => {
  await pick(async () => ({ kind: 'open', to: '/m/tv.kroma.notes/pins' }));

  await waitFor(() => expect(alert).toHaveBeenCalledWith('content.moduleActionDone Pin'));
});

it('reloads the series the module changed', async () => {
  const { asked } = await pick(async () => ({ kind: 'refresh' }));

  await waitFor(() => expect(asked).toHaveBeenCalledWith({ queryKey: ['media', 'show', 'sh1'] }));
  expect(alert).not.toHaveBeenCalled();
});

it('says what the server answered when the action failed', async () => {
  const refused = new KromaApiError(502, 'failed', { error: 'This feature did not answer.' });

  await pick(() => Promise.reject(refused));

  await waitFor(() => expect(alert).toHaveBeenCalledWith('This feature did not answer.'));
});
