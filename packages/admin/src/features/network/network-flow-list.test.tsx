// @vitest-environment jsdom

import type { Flow } from '@kromatv/client/network';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flowOf } from '#admin/shared/network/network.fixture';
import { FlowList } from '#admin/features/network/network-flow-list.component';

const modules = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useModules: () => modules(),
}));

afterEach(cleanup);

function mount(flows: readonly Flow[]) {
  modules.mockReturnValue([{ id: 'tv.kroma.torrents', name: 'Torrent downloads' }]);
  render(
    <KitProvider>
      <I18nProvider locale="en">
        <FlowList flows={flows} />
      </I18nProvider>
    </KitProvider>,
  );
}

describe('the connection journal on a phone', () => {
  it('leads each row with where the connection went, then who made it and why', () => {
    mount([
      flowOf({
        caller: 'tv.kroma.torrents',
        purpose: 'trackers',
        host: 'tracker.example',
        port: 1337,
        route: 'vpn',
      }),
    ]);

    expect(screen.getByText('tracker.example:1337')).toBeTruthy();
    expect(screen.getByText('Torrent downloads · trackers')).toBeTruthy();
    expect(screen.getByText('VPN')).toBeTruthy();
  });

  it('reads what the connection did on a quieter line', () => {
    mount([flowOf({ status: 200, bytesIn: 2048, bytesOut: 512, durationMs: 1450 })]);

    expect(screen.getByText('GET · 200 · 2 KB / 512 B · 1.5 s')).toBeTruthy();
  });

  it('says why a refused connection failed', () => {
    mount([flowOf({ route: 'blocked', status: null, error: 'refused' })]);

    expect(screen.getByText('refused')).toBeTruthy();
    expect(screen.getByText('Blocked')).toBeTruthy();
  });
});
