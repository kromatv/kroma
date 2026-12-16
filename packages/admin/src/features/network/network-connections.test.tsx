// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { FlowsView } from '@kromatv/client/network';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen, windowWidth } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { measureEveryBox } from '#admin/shared/platform/console.fixture';
import { flowOf, RULES_VIEW } from '#admin/shared/network/network.fixture';
import { NetworkConnections } from '#admin/features/network/network-connections.component';
import { FLOW_PAGE_SIZE } from '#admin/shared/network/network-flows';

const api = vi.hoisted(() => ({
  flows: vi.fn(),
  rules: vi.fn(),
  modules: vi.fn(),
}));

vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAdminHost: () => ({
    client: {
      network: { flows: api.flows, rules: api.rules },
    },
  }),
  useModules: () => api.modules(),
}));

const inputHost = createInputTestHost();

function Providers({ children }: Readonly<{ children?: ReactNode }>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={queryClient}>
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        {onScreen(<>{children}</>)}
      </KitProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  api.rules.mockResolvedValue(structuredClone(RULES_VIEW));
  api.modules.mockReturnValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  windowWidth(0);
});

describe('the connections tab', () => {
  it('lists the journal the server sends, numbered as the server numbers it', async () => {
    const body = { flows: [flowOf({ id: 4182, host: 'image.tmdb.org' })], total: 1 };
    api.flows.mockImplementation(async () => FlowsView.parse(body));

    render(<NetworkConnections />, { wrapper: Providers });

    expect(await screen.findByText('image.tmdb.org:443')).toBeTruthy();
  });

  it('asks for one page at a time and no pager when one page holds everything', async () => {
    const body = { flows: [flowOf({ id: 4182 })], total: 1 };
    api.flows.mockImplementation(async () => FlowsView.parse(body));

    render(<NetworkConnections />, { wrapper: Providers });

    await screen.findByText('api.themoviedb.org:443');
    expect(api.flows).toHaveBeenCalledWith({ limit: FLOW_PAGE_SIZE });
    expect(screen.queryByLabelText('Page 2')).toBeNull();
  });

  it('jumps to a later page from the newest connection it was showing', async () => {
    const body = { flows: [flowOf({ id: 4182 })], total: FLOW_PAGE_SIZE + 1 };
    api.flows.mockImplementation(async () => FlowsView.parse(body));
    render(<NetworkConnections />, { wrapper: Providers });

    fireEvent.click(await screen.findByLabelText('Page 2'));

    await waitFor(() =>
      expect(api.flows).toHaveBeenLastCalledWith({
        limit: FLOW_PAGE_SIZE,
        offset: FLOW_PAGE_SIZE,
        before: 4183,
      }),
    );
  });

  it('says the server has made no connection yet', async () => {
    api.flows.mockImplementation(async () => FlowsView.parse({ flows: [], total: 0 }));

    render(<NetworkConnections />, { wrapper: Providers });

    expect(await screen.findByText('No connections yet')).toBeTruthy();
  });

  it('says nothing matches once a filter narrows the journal', async () => {
    windowWidth(1200);
    api.flows.mockImplementation(async () => FlowsView.parse({ flows: [], total: 0 }));
    render(<NetworkConnections />, { wrapper: Providers });
    await screen.findByText('No connections yet');

    fireEvent.click(screen.getByRole('radio', { name: 'Blocked' }));

    expect(await screen.findByText('No connection matches')).toBeTruthy();
    await waitFor(() =>
      expect(api.flows).toHaveBeenLastCalledWith({ limit: FLOW_PAGE_SIZE, verdict: 'blocked' }),
    );
  });

  it('narrows the journal from the filter sheet on a phone', async () => {
    api.flows.mockImplementation(async () => FlowsView.parse({ flows: [], total: 0 }));
    inputHost.render(<NetworkConnections />, { wrapper: Providers });
    await screen.findByText('No connections yet');

    expect(screen.queryByRole('radio', { name: 'Blocked' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const blocked = await screen.findByRole('radio', { name: 'Blocked' });
    inputHost.clearPressGuard();
    fireEvent.click(blocked);

    expect(await screen.findByText('No connection matches')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('folds its filters into their button beside the search where they do not fit its line', async () => {
    windowWidth(860);
    api.flows.mockImplementation(async () => FlowsView.parse({ flows: [], total: 0 }));

    render(<NetworkConnections />, { wrapper: Providers });
    await screen.findByText('No connections yet');

    expect(screen.queryByRole('radio', { name: 'Blocked' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('folds its filters by the width of its own line, not the window', async () => {
    windowWidth(1200);
    api.flows.mockImplementation(async () => FlowsView.parse({ flows: [], total: 0 }));
    render(<NetworkConnections />, { wrapper: Providers });
    await screen.findByText('No connections yet');

    measureEveryBox(document, 800);

    expect(screen.queryByRole('radio', { name: 'Blocked' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy();
  });

  it.each([390, 860])(
    'lists each connection as a row rather than a table %i wide',
    async (width) => {
      windowWidth(width);
      const body = { flows: [flowOf({ host: 'image.tmdb.org' })], total: 1 };
      api.flows.mockImplementation(async () => FlowsView.parse(body));

      render(<NetworkConnections />, { wrapper: Providers });

      expect(await screen.findByText('image.tmdb.org:443')).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
    },
  );

  it('keeps the table where its line is wide', async () => {
    windowWidth(1200);
    const body = { flows: [flowOf({ host: 'image.tmdb.org' })], total: 1 };
    api.flows.mockImplementation(async () => FlowsView.parse(body));

    render(<NetworkConnections />, { wrapper: Providers });

    expect(await screen.findByRole('table')).toBeTruthy();
  });

  it('says the journal could not load instead of loading forever', async () => {
    api.flows.mockRejectedValue(new KromaApiError(403, 'GET failed (403)', { error: 'Refusé' }));

    render(<NetworkConnections />, { wrapper: Providers });

    expect(await screen.findByText('This could not be loaded')).toBeTruthy();
    expect(screen.getByText('Refusé')).toBeTruthy();
  });
});
