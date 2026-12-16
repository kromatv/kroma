// @vitest-environment jsdom
import type { StoreRegistryPreview } from '@kromatv/client/modules';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ previewRegistry: vi.fn() }));

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => store }));

import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { AddRegistry } from '#admin/features/modules/module-registry-add.component';

const inputHost = createInputTestHost();
const KEYBOARD = { entry: { physicalKeyboard: true } };
const MINE = 'https://mine.test/modules.json';

const SERVES_ONE: StoreRegistryPreview = {
  ok: true,
  moduleCount: 1,
  modules: [{ id: 'tv.x.alpha', name: 'Alpha', version: '1.0.0', library: false }],
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function show(onAdd = vi.fn()) {
  inputHost.render(
    <ConsoleStage>
      <KitProvider config={KEYBOARD}>
        <AddRegistry busy={false} onAdd={onAdd} />
      </KitProvider>
    </ConsoleStage>,
  );
  return onAdd;
}

function type(placeholder: string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
}

function press(name: string) {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name }));
}

async function verify(url: string) {
  type('https://.../modules.json', url);
  press('Verify');
  await waitFor(() => expect(store.previewRegistry).toHaveBeenCalledWith(url));
}

it('shows what a registry serves once its URL is verified', async () => {
  show();

  store.previewRegistry.mockResolvedValue(SERVES_ONE);

  await verify(MINE);

  expect(await screen.findByText('1 module(s) served by this catalog')).toBeTruthy();
  expect(screen.getByText('Alpha v1.0.0')).toBeTruthy();
});

it('says why a URL cannot be read as a catalog', async () => {
  show();

  store.previewRegistry.mockResolvedValue({
    ok: false,
    error: 'not JSON',
    moduleCount: 0,
    modules: [],
  });

  await verify(MINE);

  expect(await screen.findByText("This URL can't be read as a catalog")).toBeTruthy();
  expect(screen.getByText('not JSON')).toBeTruthy();
});

it('refuses a registry URL that is not https', () => {
  show();

  type('https://.../modules.json', 'http://mine.test/modules.json');

  expect(screen.getByText('A registry URL must start with https://')).toBeTruthy();
});

it('adds a registry that read cleanly, named by its URL when it has no name', async () => {
  const onAdd = show();
  store.previewRegistry.mockResolvedValue(SERVES_ONE);
  await verify(MINE);
  await screen.findByText('Alpha v1.0.0');

  press('Add');

  expect(onAdd).toHaveBeenCalledWith({ name: MINE, url: MINE, enabled: true });
});

it('adds a registry under the name typed for it', async () => {
  const onAdd = show();
  store.previewRegistry.mockResolvedValue(SERVES_ONE);
  type('Name', 'Mine');
  await verify(MINE);
  await screen.findByText('Alpha v1.0.0');

  press('Add');

  expect(onAdd).toHaveBeenCalledWith({ name: 'Mine', url: MINE, enabled: true });
});
