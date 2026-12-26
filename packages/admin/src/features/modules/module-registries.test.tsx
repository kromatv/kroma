import type { StoreRegistry, StoreRegistryPreview } from '@kromatv/client/modules';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ adminApi: vi.fn(), previewRegistry: vi.fn() }));

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => store }));

import { RegistriesList } from '#admin/features/modules/module-registries.component';
import { catalogOf, catalogRow } from '#admin/features/modules/module-store.fixture';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

const inputHost = createInputTestHost();
const KEYBOARD = { entry: { physicalKeyboard: true } };

const OFFICIAL: StoreRegistry = {
  name: 'Official',
  url: 'https://modules.kroma.test/registry.json',
  official: true,
  community: false,
  enabled: true,
  moduleCount: 21,
  shadowed: [],
};
const COMMUNITY: StoreRegistry = {
  ...OFFICIAL,
  name: 'Community',
  url: 'https://modules.kroma.test/community/registry.json',
  official: false,
  community: true,
  enabled: false,
  moduleCount: 0,
};
const MINE: StoreRegistry = {
  ...OFFICIAL,
  name: 'Mine',
  url: 'https://mine.test/registry.json',
  official: false,
  moduleCount: 1,
  shadowed: ['tv.x.board'],
};
const BROKEN: StoreRegistry = { ...MINE, name: '', url: 'https://gone.test/registry.json' };

const SERVED: StoreRegistryPreview = {
  ok: true,
  moduleCount: 1,
  modules: [{ id: 'tv.x.notes', name: 'Notes', version: '1.0.0', library: false }],
};

const refresh = vi.fn(() => Promise.resolve());

function show(registries: StoreRegistry[] = [MINE, COMMUNITY, OFFICIAL]) {
  const catalog = { ...catalogOf([catalogRow('tv.x.notes', { source: 'Mine' })]), registries };
  inputHost.render(
    <KitProvider config={KEYBOARD}>
      <ConsoleStage>
        <RegistriesList catalog={catalog} refresh={refresh} />
      </ConsoleStage>
    </KitProvider>,
  );
}

const saved = (setting: Record<string, unknown>) => [
  '/settings',
  { method: 'PUT', body: JSON.stringify(setting) },
];
const stored = ({ name, url, enabled }: StoreRegistry) => ({ name, url, enabled });

const field = (name: string) => screen.queryByRole('textbox', { name });

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

async function openForm(name: string) {
  press(name);
  await screen.findByRole('dialog');
}

function write(name: string, value: string) {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

beforeEach(() => {
  store.adminApi.mockResolvedValue(undefined);
  store.previewRegistry.mockResolvedValue(SERVED);
});

describe('the list of registries', () => {
  it('goes in the order they win, with what each serves', () => {
    show();

    const rows = screen.getAllByText(/^(Official|Community|Mine)$/).map((row) => row.textContent);
    expect(rows).toEqual(['Official', 'Community', 'Mine']);
    expect(screen.getByText('21 modules')).toBeTruthy();
    expect(screen.getByText(/^1 module · 1 hidden/)).toBeTruthy();
    expect(screen.getByText('Disabled')).toBeTruthy();
  });

  it('says why one cannot be read, under its address when it has no name', () => {
    show([OFFICIAL, { ...BROKEN, error: 'HTTP 404' }]);

    expect(screen.getByText('HTTP 404')).toBeTruthy();
    expect(screen.getByRole('button', { name: BROKEN.url })).toBeTruthy();
  });

  it('turns the community one on in the setting of its own', async () => {
    show();

    fireEvent.click(screen.getByRole('switch', { name: 'Community' }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(store.adminApi).toHaveBeenCalledWith(...saved({ moduleCommunityRegistry: true }));
  });

  it('turns an added one off and leaves the others as they are', async () => {
    show([OFFICIAL, MINE, BROKEN]);

    fireEvent.click(screen.getByRole('switch', { name: 'Mine' }));

    const kept = [{ ...stored(MINE), enabled: false }, stored(BROKEN)];
    await waitFor(() =>
      expect(store.adminApi).toHaveBeenCalledWith(...saved({ moduleRegistries: kept })),
    );
  });

  it('says why the server refused a change', async () => {
    store.adminApi.mockRejectedValue(new Error('The disk is full'));
    show();

    fireEvent.click(screen.getByRole('switch', { name: 'Mine' }));

    expect(await screen.findByText('The disk is full')).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('the registry dialog', () => {
  it('reads an address before it adds it, named after its host', async () => {
    show([OFFICIAL]);
    await openForm('Add a registry');
    expect(field('Name')).toBeNull();

    write('Address', ' https://new.test/registry.json ');
    press('Verify');

    expect(await screen.findByText('1 module in this catalog')).toBeTruthy();
    expect(screen.getByText('Notes')).toBeTruthy();
    expect(store.adminApi).not.toHaveBeenCalled();
    press('Add');

    const added = { name: 'new.test', url: 'https://new.test/registry.json', enabled: true };
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.previewRegistry).toHaveBeenCalledWith(added.url);
    expect(store.adminApi).toHaveBeenCalledWith(...saved({ moduleRegistries: [added] }));
  });

  it('keeps the name the operator gives it', async () => {
    show([OFFICIAL]);
    await openForm('Add a registry');
    write('Address', 'https://new.test/registry.json');
    press('Verify');
    await screen.findByText('1 module in this catalog');

    write('Name', 'Friends');
    press('Add');

    const added = { name: 'Friends', url: 'https://new.test/registry.json', enabled: true };
    await waitFor(() =>
      expect(store.adminApi).toHaveBeenCalledWith(...saved({ moduleRegistries: [added] })),
    );
  });

  it('does not add one it cannot read, and asks again once the address changes', async () => {
    store.previewRegistry.mockResolvedValue({
      ...SERVED,
      ok: false,
      error: 'HTTP 404',
      modules: [],
    });
    show([OFFICIAL]);
    await openForm('Add a registry');
    write('Address', 'https://bad.test/registry.json');
    press('Verify');

    expect(await screen.findByText('HTTP 404')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    write('Address', 'https://other.test/registry.json');

    expect(screen.queryByText('HTTP 404')).toBeNull();
  });

  it('takes only an https address', async () => {
    show([OFFICIAL]);
    await openForm('Add a registry');

    write('Address', 'http://new.test/registry.json');

    expect(screen.getByText('A registry URL must start with https://')).toBeTruthy();
    press('Verify');
    expect(store.previewRegistry).not.toHaveBeenCalled();
  });

  it('renames an added one without reading it again', async () => {
    show();
    await openForm('Mine');

    write('Name', 'Ours');
    press('Save');

    const kept = [{ ...stored(MINE), name: 'Ours' }];
    await waitFor(() =>
      expect(store.adminApi).toHaveBeenCalledWith(...saved({ moduleRegistries: kept })),
    );
    expect(store.previewRegistry).not.toHaveBeenCalled();
  });

  it('removes an added one', async () => {
    show();
    await openForm('Mine');

    press('Remove this registry');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.adminApi).toHaveBeenCalledWith(...saved({ moduleRegistries: [] }));
  });

  it('puts the official one back on its default address when left empty', async () => {
    show();
    await openForm('Official');
    const dialog = within(screen.getByRole('dialog', { name: 'Official registry' }));
    expect(field('Name')).toBeNull();
    expect(dialog.queryByRole('button', { name: 'Remove this registry' })).toBeNull();

    write('Address', '');
    press('Save');

    await waitFor(() =>
      expect(store.adminApi).toHaveBeenCalledWith(...saved({ moduleRegistryUrl: '' })),
    );
  });
});
