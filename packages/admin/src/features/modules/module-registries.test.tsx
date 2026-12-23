// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import type { StoreRegistry } from '@kromatv/client/modules';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ fetchStoreCatalog: vi.fn(), adminApi: vi.fn() }));

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => store }));

import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { RegistriesDrawer } from '#admin/features/modules/module-registries.component';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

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

function listing(registries: StoreRegistry[]) {
  store.fetchStoreCatalog.mockResolvedValue({
    schema: 1,
    serverVersion: '0.1.39',
    registryUrl: registries[0]?.url ?? '',
    registries,
    modules: [],
    setup: [],
  });
}

async function openDrawer(): Promise<HTMLElement> {
  inputHost.render(
    <ConsoleStage>
      <RegistriesDrawer />
    </ConsoleStage>,
  );
  act(() => {
    void RegistriesDrawer.call({});
  });
  const remove = await screen.findByRole('button', { name: 'Remove' });
  inputHost.clearPressGuard();
  return remove;
}

it('says why the registries cannot be read, with none to change', async () => {
  store.fetchStoreCatalog.mockRejectedValue(
    new KromaApiError(500, 'broken', { error: 'The disk is full' }),
  );
  inputHost.render(
    <ConsoleStage>
      <RegistriesDrawer />
    </ConsoleStage>,
  );

  act(() => {
    void RegistriesDrawer.call({});
  });

  expect(await screen.findByText('The disk is full')).toBeTruthy();
  expect(screen.queryByLabelText('URL')).toBeNull();
});

it('saves the registry list without the one the admin removed', async () => {
  listing([registry('official', true), COMMUNITY, registry('mine', false)]);
  const remove = await openDrawer();

  const save = store.adminApi.mockResolvedValue(undefined);

  fireEvent.click(remove);

  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('/settings', {
      method: 'PUT',
      body: JSON.stringify({ moduleRegistries: [] }),
    }),
  );
});

it('shows the community registry after the official one and before the added ones', async () => {
  listing([registry('official', true), COMMUNITY, registry('mine', false)]);

  await openDrawer();

  const switches = screen.getAllByRole('switch').map((el) => el.getAttribute('aria-label'));
  expect(switches).toEqual(['Community', 'mine']);
  const official = screen.getByText('Official');
  const community = screen.getByRole('switch', { name: 'Community' });
  expect(official.compareDocumentPosition(community)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.getByText(/independent authors/)).toBeTruthy();
});

it('turns the community registry on through the settings', async () => {
  listing([registry('official', true), COMMUNITY, registry('mine', false)]);
  await openDrawer();

  const save = store.adminApi.mockResolvedValue(undefined);

  fireEvent.click(screen.getByRole('switch', { name: 'Community' }));

  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('/settings', {
      method: 'PUT',
      body: JSON.stringify({ moduleCommunityRegistry: true }),
    }),
  );
});
