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
  repository: false,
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

const KEY = 'ed25519-11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=';
const REPOSITORY: StoreRegistry = {
  ...MINE,
  name: 'acme/notes',
  url: 'https://github.com/acme/notes',
  repository: true,
  signer: KEY,
};

const SERVED: StoreRegistryPreview = {
  ok: true,
  repository: false,
  unsigned: 0,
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
const stored = ({ name, url, signer, enabled }: StoreRegistry) => ({ name, url, signer, enabled });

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

  it('places a repository by its address without the scheme', () => {
    show([OFFICIAL, REPOSITORY]);

    expect(screen.getByText('github.com/acme/notes')).toBeTruthy();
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

  it('adds a repository by the address that answered, with the key that signs its modules', async () => {
    store.previewRegistry.mockResolvedValue({
      ...SERVED,
      url: REPOSITORY.url,
      repository: true,
      signer: KEY,
    });
    show([OFFICIAL]);
    await openForm('Add a registry');
    write('Address', 'https://github.com/acme/notes/tree/main');
    press('Verify');

    expect(await screen.findByText(KEY)).toBeTruthy();
    press('Add');

    await waitFor(() =>
      expect(store.adminApi).toHaveBeenCalledWith(
        ...saved({ moduleRegistries: [stored(REPOSITORY)] }),
      ),
    );
  });

  it('says which modules of a repository nobody signed', async () => {
    store.previewRegistry.mockResolvedValue({ ...SERVED, repository: true, unsigned: 1 });
    show([OFFICIAL]);
    await openForm('Add a registry');
    write('Address', 'https://github.com/acme/notes');
    press('Verify');

    expect(await screen.findByText("1 module isn't signed")).toBeTruthy();
  });

  it.each([
    { registry: 'one that is no repository', served: { repository: false, unsigned: 1 } },
    { registry: 'a repository signed whole', served: { repository: true, unsigned: 0 } },
  ])('says nothing about signatures for $registry', async ({ served }) => {
    store.previewRegistry.mockResolvedValue({ ...SERVED, ...served });
    show([OFFICIAL]);
    await openForm('Add a registry');
    write('Address', 'https://new.test/registry.json');
    press('Verify');

    expect(await screen.findByText('1 module in this catalog')).toBeTruthy();
    expect(screen.queryByText(/signed/)).toBeNull();
  });

  it('keeps the key of a renamed repository, and drops it when the address changes', async () => {
    show([OFFICIAL, REPOSITORY]);
    await openForm('acme/notes');
    expect(screen.getByText(KEY)).toBeTruthy();

    write('Name', 'Notes');
    press('Save');
    await waitFor(() =>
      expect(store.adminApi).toHaveBeenCalledWith(
        ...saved({ moduleRegistries: [{ ...stored(REPOSITORY), name: 'Notes' }] }),
      ),
    );
    await openForm('acme/notes');
    write('Address', 'https://github.com/acme/other');

    expect(screen.queryByText(KEY)).toBeNull();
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

  it.each([
    { typed: 'as it is listed', address: REPOSITORY.url },
    { typed: 'the way its page writes it', address: 'https://github.com/acme/notes/tree/main' },
  ])('does not add a second time one typed $typed', async ({ address }) => {
    store.previewRegistry.mockResolvedValue({ ...SERVED, url: REPOSITORY.url, repository: true });
    show([OFFICIAL, REPOSITORY]);
    await openForm('Add a registry');

    write('Address', address);
    press('Verify');

    expect(await screen.findByText('This registry is already in the list')).toBeTruthy();
    expect(field('Name')).toBeNull();
    expect(store.adminApi).not.toHaveBeenCalled();
  });

  it('takes only an https address', async () => {
    show([OFFICIAL]);
    await openForm('Add a registry');

    write('Address', 'http://new.test/registry.json');

    expect(screen.getByText('A registry URL must start with https://')).toBeTruthy();
    press('Verify');
    expect(store.previewRegistry).not.toHaveBeenCalled();
  });

  it('asks for https only once another address is typed', async () => {
    show([{ ...OFFICIAL, url: 'http://127.0.0.1/registry.json' }]);
    await openForm('Add a registry');
    expect(screen.queryByText('A registry URL must start with https://')).toBeNull();
    press('Cancel');

    await openForm('Official');

    expect(screen.queryByText('A registry URL must start with https://')).toBeNull();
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
