import { ModuleId, type StoreBundleInspection } from '@kromatv/client/modules';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, declared, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = await vi.hoisted(async () => {
  const { moduleApiMock } = await import('#admin/features/modules/module-store.fixture');
  return moduleApiMock();
});

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => api }));

import type { AdminTarget, PickedFile } from '#admin/shared/platform/admin-platform';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { InstallModal } from '#admin/features/modules/module-install.component';
import {
  catalogOf,
  catalogRow,
  heldModule,
  OWNER,
  planOf,
} from '#admin/features/modules/module-store.fixture';
import { RegistriesDrawer } from '#admin/features/modules/module-registries.component';
import { OpProgress } from '#admin/features/modules/module-store-action.component';
import { UploadConsentModal } from '#admin/features/modules/module-upload-consent.component';
import { ModulesScreen } from '#admin/features/modules/modules.component';

const inputHost = createInputTestHost();
const KEYBOARD = { entry: { physicalKeyboard: true } };

const VPN = heldModule('tv.kroma.vpn', {
  name: 'VPN',
  contributes: [{ point: 'network', id: 'wireguard' }],
  origin: { kind: 'registry', installedAt: 0, localBuild: false, official: true },
});
const NOTES = heldModule('tv.x.notes', {
  name: 'Notes',
  running: false,
  permissions: undefined,
  consumes: [{ point: 'tv.x.board/pin' }],
  unmet: ['tv.x.board/pin'],
  origin: { kind: 'upload', installedAt: 0, localBuild: true, official: false },
});

const CATALOG = catalogOf([
  catalogRow('tv.kroma.vpn', {
    name: 'VPN',
    version: '1.2.0',
    installedVersion: '1.0.0',
    updateAvailable: true,
    size: 2_000_000,
  }),
  catalogRow('tv.kroma.torrents', { name: 'Torrents', size: 4_000_000, library: true }),
  catalogRow('tv.kroma.trailers', { name: 'Trailers', installedVersion: '1.0.0' }),
  catalogRow('tv.x.old', {
    name: 'Old',
    compatible: false,
    source: 'Friends',
    refusal: { kind: 'native' },
  }),
]);

interface Stage {
  modules?: ReturnType<typeof heldModule>[];
  catalog?: ReturnType<typeof catalogOf>;
  opened?: AdminTarget[];
  file?: PickedFile;
  refreshed?: () => void;
  user?: typeof OWNER | null;
}

function show({
  modules = [VPN, NOTES],
  catalog = CATALOG,
  opened,
  file,
  refreshed,
  user = OWNER,
}: Stage = {}) {
  api.fetchAdminModules.mockResolvedValue(modules);
  api.fetchStoreCatalog.mockResolvedValue(catalog);
  const client = answeringClient({
    'GET /admin/modules/places': { places: {} },
  });
  inputHost.render(
    <KitProvider config={KEYBOARD}>
      <ConsoleStage
        client={client}
        user={user}
        opened={opened}
        file={file}
        onRefreshModules={refreshed}
      >
        <ModulesScreen />
        <InstallModal />
        <UploadConsentModal />
        <RegistriesDrawer />
      </ConsoleStage>
    </KitProvider>,
  );
}

function press(element: Element) {
  fireEvent.click(element);
}

async function catalogShown() {
  await screen.findByRole('radio', { name: 'Updates · 1' });
  measureEveryBox(document);
  await screen.findByText('Torrents');
}

async function tab(name: RegExp) {
  press(await screen.findByRole('radio', { name }));
}

beforeEach(() => {
  windowWidth(1200);
});

describe('the modules page', () => {
  it('keeps an account that may not manage the server out', () => {
    show({ user: null });

    expect(screen.queryByText('Modules')).toBeNull();
    expect(api.fetchAdminModules).not.toHaveBeenCalled();
  });

  it('counts what the server holds and what waits for an update on its tabs', async () => {
    show();

    expect(await screen.findByRole('radio', { name: 'Installed · 2' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Updates · 1' })).toBeTruthy();
  });
});

describe('the modules page on a phone', () => {
  it('keeps the registries and the upload in one menu at the end of the tab row', async () => {
    windowWidth(390);
    show();
    await screen.findByRole('combobox', { name: /^Modules/ });

    expect(screen.queryByRole('button', { name: 'Registries' })).toBeNull();
    press(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.getByRole('menuitem', { name: 'Registries' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Upload .kmod' })).toBeTruthy();
  });
});

async function onPhone(ask: Parameters<typeof show>[0] = {}) {
  windowWidth(390);
  show(ask);
  await screen.findByText('Torrents');
}

describe('the catalog on a phone', () => {
  it('says what stands in the way, and names a source that is not the official one', async () => {
    await onPhone();

    expect(screen.getByText('A native build, which this server no longer runs')).toBeTruthy();
    expect(screen.getByText('Friends')).toBeTruthy();
    expect(screen.getByText('v1.2.0 available')).toBeTruthy();
    expect(screen.queryByText('Incompatible')).toBeNull();
  });

  it('says in one sentence what each module does', async () => {
    await onPhone({
      catalog: catalogOf([
        catalogRow('tv.kroma.torrents', {
          name: 'Torrents',
          description: 'Fetches files. Slowly.',
        }),
        catalogRow('tv.x.board', { name: 'Board', description: 'A wall', tagline: 'Pin it.' }),
      ]),
    });

    expect(screen.getByText('Fetches files.')).toBeTruthy();
    expect(screen.getByText('Pin it.')).toBeTruthy();
  });

  it('keeps the install button out of the row that opens the module', async () => {
    const opened: AdminTarget[] = [];
    await onPhone({ opened });

    const install = screen.getByRole('button', { name: 'Install' });
    expect(install.parentElement?.closest('[role="button"]')).toBeNull();
    press(screen.getByRole('button', { name: 'Trailers' }));

    expect(opened).toEqual([{ to: '/admin/modules/$id', params: { id: 'tv.kroma.trailers' } }]);
  });

  it('waits for the catalog with rows', async () => {
    windowWidth(390);
    show();
    api.fetchStoreCatalog.mockReturnValue(new Promise(() => undefined));

    expect(screen.queryByText('Torrents')).toBeNull();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });
});

describe('the installed modules on a phone', () => {
  it('are rows that open their page, each with its switch beside it', async () => {
    windowWidth(390);
    show();
    await screen.findByRole('combobox', { name: /^Modules/ });
    fireEvent.click(screen.getByRole('combobox', { name: /^Modules/ }));
    fireEvent.click(await screen.findByRole('option', { name: /Installed/ }));

    const [first] = await screen.findAllByRole('switch');
    expect(first?.parentElement?.closest('[role="button"]')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('the catalog', () => {
  it('offers every module by name, with what this server can do with each', async () => {
    show();
    await catalogShown();

    expect(screen.getAllByText(/^(Old|Torrents|Trailers|VPN)$/).map((n) => n.textContent)).toEqual([
      'Old',
      'Torrents',
      'Trailers',
      'VPN',
    ]);
    expect(screen.getByText('Incompatible')).toBeTruthy();
    expect(screen.getByText('A native build, which this server no longer runs')).toBeTruthy();
    expect(screen.getByText('· Friends')).toBeTruthy();
    expect(screen.getByText('· Library')).toBeTruthy();
    expect(screen.getByText('· v1.2.0 available')).toBeTruthy();
  });

  it.each<[string, (plan: HTMLElement) => Promise<void> | void, number]>([
    [
      'reads the lists again after an install was tried',
      async (plan: HTMLElement) => {
        press(within(plan).getByRole('button', { name: 'Install' }));
        press(await within(plan).findByRole('button', { name: 'Close' }));
      },
      1,
    ],
    [
      'reads nothing again after its plan was left alone',
      (plan: HTMLElement) => press(within(plan).getByRole('button', { name: 'Cancel' })),
      0,
    ],
  ])('%s', async (_name, answer, readings) => {
    const refreshed = vi.fn();
    show({ refreshed });
    api.fetchInstallPlan.mockResolvedValue(planOf('tv.kroma.torrents', 'Torrents'));
    api.installById.mockRejectedValue(new Error('disk is full'));
    await catalogShown();

    press(screen.getByRole('button', { name: 'Install' }));
    const plan = await screen.findByRole('dialog');
    await within(plan).findByText('Torrents');
    await answer(plan);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.fetchInstallPlan).toHaveBeenCalledWith('tv.kroma.torrents', []);
    expect(refreshed).toHaveBeenCalledTimes(readings);
  });

  it('updates a module that asks for nothing more at once', async () => {
    const refreshed = vi.fn();
    show({ refreshed });
    api.updateModules.mockResolvedValue({ updated: [], failed: [], needsConsent: [] });
    await catalogShown();

    press(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(api.updateModules).toHaveBeenCalledWith(['tv.kroma.vpn']));
    await waitFor(() => expect(refreshed).toHaveBeenCalled());
  });

  it('sets each module icon beside its name, on a padded card', async () => {
    show();
    await catalogShown();

    const card = screen.getByRole('button', { name: 'Trailers' });

    expect(declared(card, 'flexDirection')).toBe('row');
    expect(declared(card, 'paddingTop')).toBe('16px');
  });

  it('opens a module page from its card', async () => {
    const opened: AdminTarget[] = [];
    show({ opened });
    await catalogShown();

    press(screen.getByText('Trailers'));

    expect(opened).toEqual([{ to: '/admin/modules/$id', params: { id: 'tv.kroma.trailers' } }]);
  });

  it('narrows to the modules a search names', async () => {
    show();
    await catalogShown();

    fireEvent.change(screen.getByLabelText('Search modules...'), { target: { value: 'zzz' } });

    expect(await screen.findByText('No module matches “zzz”.')).toBeTruthy();
  });

  it('waits for the catalog with cards, and for the installed ones with rows', async () => {
    show();
    api.fetchStoreCatalog.mockReturnValue(new Promise(() => undefined));
    api.fetchAdminModules.mockReturnValue(new Promise(() => undefined));

    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    await tab(/^Installed/);

    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('says why no catalog could be read', async () => {
    show({ catalog: catalogOf([], 'registry unreachable') });

    expect(await screen.findByText('registry unreachable')).toBeTruthy();
    expect(screen.getByText('No module catalog could be fetched')).toBeTruthy();
  });
});

describe('a card an operation is working on', () => {
  it('shows the phase and, while downloading, how far it came', () => {
    render(
      <ConsoleStage>
        <OpProgress
          op={{ id: ModuleId.parse('tv.kroma.vpn'), phase: 'download', received: 1, total: 4 }}
        />
      </ConsoleStage>,
    );

    expect(screen.getByText('Downloading')).toBeTruthy();
    expect(screen.getByText('25%')).toBeTruthy();
  });
});

describe('the installed modules', () => {
  it('flags what each one lacks and where it came from', async () => {
    show();
    await tab(/^Installed/);

    expect(await screen.findByText('Declares nothing')).toBeTruthy();
    expect(screen.getByText('Local build')).toBeTruthy();
    expect(screen.getByText('Inert')).toBeTruthy();
    expect(screen.getByText('Not running')).toBeTruthy();
    expect(screen.getByText('v1.2.0 available')).toBeTruthy();
    expect(screen.getByText('tv.kroma.vpn · v1.0.0 · Registry')).toBeTruthy();
    expect(screen.getByText('wireguard', { exact: false })).toBeTruthy();
    expect(screen.queryByText('No longer offered')).toBeNull();
  });

  it('flags one that no registry offers any more', async () => {
    const origin = { kind: 'registry', installedAt: 0, localBuild: false, official: true } as const;
    show({ modules: [VPN, heldModule('tv.kroma.together', { origin })] });
    await tab(/^Installed/);

    expect(await screen.findAllByText('No longer offered')).toHaveLength(1);
  });

  it('switches a module off and says what the server warned', async () => {
    show();
    api.setModuleEnabled.mockResolvedValue({
      id: ModuleId.parse('tv.kroma.vpn'),
      enabled: false,
      warning: 'held',
    });
    await tab(/^Installed/);

    press(await screen.findByRole('switch', { name: 'VPN' }));

    expect(await screen.findByText('held')).toBeTruthy();
    expect(api.setModuleEnabled).toHaveBeenCalledWith('tv.kroma.vpn', false);
  });

  it('says so when the server holds none', async () => {
    show({ modules: [] });
    await tab(/^Installed/);

    expect(await screen.findByText('No module is installed yet')).toBeTruthy();
  });
});

describe('the other tabs', () => {
  it('lists the points the modules answer and call', async () => {
    show();
    await tab(/^Extension points/);

    expect(await screen.findByText('network')).toBeTruthy();
    expect(screen.getByText('Unanswered')).toBeTruthy();
    expect(screen.getByText('VPN · wireguard')).toBeTruthy();
    expect(screen.getByText('Called by: Notes')).toBeTruthy();
  });

  it('shows the places the enabled modules fill', async () => {
    show({ modules: [] });
    await tab(/^Places/);

    expect(await screen.findByText('No enabled module adds anything to the app.')).toBeTruthy();
  });

  it('updates every outdated module at once and says what was held back', async () => {
    show();
    api.updateModules.mockResolvedValue({
      updated: [],
      failed: [],
      needsConsent: ['tv.kroma.vpn'],
    });
    await tab(/^Updates/);

    press(await screen.findByRole('button', { name: 'Update all' }));

    expect(
      await screen.findByText('Asks for more than before, so it waits for you: tv.kroma.vpn'),
    ).toBeTruthy();
    expect(api.updateModules).toHaveBeenCalledWith(undefined);
  });

  it('says which update failed and why', async () => {
    show();
    api.updateModules.mockResolvedValue({
      updated: [],
      failed: [{ id: 'tv.kroma.vpn', error: 'bad checksum' }],
      needsConsent: [],
    });
    await tab(/^Updates/);

    press(await screen.findByRole('button', { name: 'Update all' }));

    expect(await screen.findByText('tv.kroma.vpn: bad checksum')).toBeTruthy();
  });

  it('shows the plan of an update that asks for more access', async () => {
    const wider = catalogRow('tv.kroma.vpn', {
      installedVersion: '1.0.0',
      version: '1.1.0',
      updateAvailable: true,
      widensPermissions: true,
    });
    show({ catalog: catalogOf([wider]) });
    api.fetchInstallPlan.mockReturnValue(new Promise(() => {}));
    await tab(/^Updates/);

    press(await screen.findByRole('button', { name: /^(Update|Review)$/ }));

    await waitFor(() => expect(api.fetchInstallPlan).toHaveBeenCalledWith('tv.kroma.vpn', []));
    expect(api.updateModules).not.toHaveBeenCalled();
  });
});

describe('the header', () => {
  const BUNDLE: StoreBundleInspection = {
    id: 'tv.x.hello',
    name: 'Hello',
    version: '0.1.0',
    widensPermissions: false,
  };

  it('installs a .kmod the operator picked, once they accept what it declares', async () => {
    const data = new Blob(['kmod']);
    const refreshed = vi.fn();
    show({ file: { name: 'hello.kmod', data }, refreshed });
    api.inspectBundle.mockResolvedValue(BUNDLE);
    api.installBundle.mockResolvedValue(undefined);

    press(await screen.findByRole('button', { name: 'Upload .kmod' }));
    press(await screen.findByRole('button', { name: 'Install' }));

    await waitFor(() => expect(api.installBundle).toHaveBeenCalledWith(data));
    expect(api.inspectBundle).toHaveBeenCalledWith(data);
    await waitFor(() => expect(refreshed).toHaveBeenCalled());
  });

  it('installs nothing when what the file declares is turned down', async () => {
    show({ file: { name: 'hello.kmod', data: new Blob(['kmod']) } });
    api.inspectBundle.mockResolvedValue(BUNDLE);

    press(await screen.findByRole('button', { name: 'Upload .kmod' }));
    press(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull());
    expect(api.installBundle).not.toHaveBeenCalled();
  });

  it('asks nothing of the server when no file is picked', async () => {
    show();

    press(await screen.findByRole('button', { name: 'Upload .kmod' }));

    expect(await screen.findByRole('button', { name: 'Upload .kmod' })).toBeTruthy();
    expect(api.inspectBundle).not.toHaveBeenCalled();
  });

  it('opens the registries', async () => {
    show();

    press(await screen.findByRole('button', { name: 'Registries' }));

    expect(await screen.findByText('Add a registry')).toBeTruthy();
  });
});
