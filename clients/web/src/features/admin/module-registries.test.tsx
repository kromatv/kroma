// @vitest-environment jsdom
import type { StoreRegistry } from '@kromatv/client/modules';
import { createQueryClient } from '@kromatv/client/query';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RegistriesDrawer } from '#web/features/admin/module-registries.component';
import { createWebRuntime, type WebRuntime } from '#web/shared/lib/api';
import { WebRuntimeProvider } from '#web/shared/lib/web-runtime';

const inputHost = createInputTestHost();

afterEach(cleanup);

function registry(name: string, official: boolean): StoreRegistry {
  return {
    name,
    url: `https://${name}.test/index.json`,
    official,
    community: false,
    enabled: true,
    moduleCount: 0,
    shadowed: [],
  };
}

const COMMUNITY: StoreRegistry = {
  ...registry('community', false),
  url: 'https://modules.kroma.tv/community/registry.json',
  community: true,
  enabled: false,
  skipped: 'disabled',
};

function runtimeListing(registries: StoreRegistry[]): WebRuntime {
  const runtime = createWebRuntime({
    client: createQueryClient({ baseUrl: 'http://kroma.test', authToken: 't' }),
  });
  vi.spyOn(runtime.moduleApi, 'fetchStoreCatalog').mockResolvedValue({
    schema: 1,
    serverVersion: '0.1.39',
    registryUrl: registries[0]?.url ?? '',
    registries,
    modules: [],
    setup: [],
  });
  return runtime;
}

async function openDrawer(runtime: WebRuntime): Promise<HTMLElement> {
  inputHost.render(
    <I18nProvider locale="en">
      <QueryClientProvider client={runtime.queryClient}>
        <WebRuntimeProvider value={runtime}>
          <RegistriesDrawer />
        </WebRuntimeProvider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  act(() => {
    void RegistriesDrawer.call({});
  });
  const remove = await screen.findByRole('button', { name: 'Remove' });
  inputHost.clearPressGuard();
  return remove;
}

it('saves the registry list without the one the admin removed', async () => {
  const runtime = runtimeListing([registry('official', true), COMMUNITY, registry('mine', false)]);
  const remove = await openDrawer(runtime);

  const save = vi.spyOn(runtime.moduleApi, 'adminApi').mockResolvedValue(undefined);

  fireEvent.click(remove);

  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('/settings', {
      method: 'PUT',
      body: JSON.stringify({ moduleRegistries: [] }),
    }),
  );
});

it('shows the community registry after the official one and before the added ones', async () => {
  const runtime = runtimeListing([registry('official', true), COMMUNITY, registry('mine', false)]);

  await openDrawer(runtime);

  const switches = screen.getAllByRole('switch').map((el) => el.getAttribute('aria-label'));
  expect(switches).toEqual(['Community', 'mine']);
  const official = screen.getByText('Official');
  const community = screen.getByRole('switch', { name: 'Community' });
  expect(official.compareDocumentPosition(community)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.getByText(/independent authors/)).toBeTruthy();
});

it('turns the community registry on through the settings', async () => {
  const runtime = runtimeListing([registry('official', true), COMMUNITY, registry('mine', false)]);
  await openDrawer(runtime);

  const save = vi.spyOn(runtime.moduleApi, 'adminApi').mockResolvedValue(undefined);

  fireEvent.click(screen.getByRole('switch', { name: 'Community' }));

  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('/settings', {
      method: 'PUT',
      body: JSON.stringify({ moduleCommunityRegistry: true }),
    }),
  );
});
