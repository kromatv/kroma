import { ModuleId } from '@kromatv/client/modules';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = await vi.hoisted(async () => {
  const { moduleApiMock } = await import('#admin/features/modules/module-store.fixture');
  return moduleApiMock();
});

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => api }));

import type { AdminTarget } from '#admin/shared/platform/admin-platform';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { ImportModuleModal } from '#admin/features/modules/module-import.component';
import { InstallModal } from '#admin/features/modules/module-install.component';
import {
  catalogOf,
  catalogRow,
  heldModule,
  OWNER,
  planOf,
} from '#admin/features/modules/module-store.fixture';
import { OpProgress } from '#admin/features/modules/module-store-action.component';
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
    news: { '2026-12-26': 'Connects faster.' },
  }),
  catalogRow('tv.kroma.torrents', {
    name: 'Torrents',
    size: 4_000_000,
    library: true,
    category: 'downloads',
  }),
  catalogRow('tv.kroma.trailers', {
    name: 'Trailers',
    installedVersion: '1.0.0',
    category: 'playback',
  }),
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
  refreshed?: () => void;
  user?: typeof OWNER | null;
}

function show({
  modules = [VPN, NOTES],
  catalog = CATALOG,
  opened,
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
      <ConsoleStage client={client} user={user} opened={opened} onRefreshModules={refreshed}>
        <ModulesScreen />
        <InstallModal />
        <ImportModuleModal />
      </ConsoleStage>
    </KitProvider>,
  );
}

function press(element: Element) {
  fireEvent.click(element);
}

async function tilesShown() {
  await screen.findByRole('heading', { name: 'Downloads' });
  measureEveryBox(document);
}

async function catalogShown() {
  await tilesShown();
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

  it('counts what the server holds on its tab, and what waits for an update above the shelves', async () => {
    show();

    expect(await screen.findByRole('radio', { name: 'Installed · 2' })).toBeTruthy();
    press(await screen.findByRole('button', { name: '1 update(s) available' }));

    expect(await screen.findByRole('button', { name: 'Update all' })).toBeTruthy();
  });
});

describe('the modules page on a phone', () => {
  it('keeps the import in the header, and every tab in one picker', async () => {
    await onPhone();

    expect(await screen.findByRole('button', { name: 'Import .kmod' })).toBeTruthy();
    press(screen.getByRole('combobox', { name: /^Modules/ }));

    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Discover',
      'Installed · 2',
      'Places',
      'Features',
      'Registries',
    ]);
  });
});

async function onPhone(ask: Parameters<typeof show>[0] = {}) {
  windowWidth(390);
  show(ask);
  await screen.findAllByRole('heading', { level: 2 });
  measureEveryBox(document);
  await screen.findByText('Torrents');
}

describe('the catalog on a phone', () => {
  it('says what stands in the way, and names a source that is not the official one', async () => {
    await onPhone();

    expect(screen.getByText('A native build, which this server no longer runs')).toBeTruthy();
    expect(screen.getByText('Friends')).toBeTruthy();
    expect(screen.getByText('v1.2.0 available')).toBeTruthy();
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
  it('stands every module on the shelf of its category, with what this server can do', async () => {
    show();
    await catalogShown();

    expect(screen.getAllByRole('heading', { level: 2 }).map((n) => n.textContent)).toEqual([
      'Playback',
      'Downloads',
      'More modules',
    ]);
    expect(screen.getByText('Incompatible')).toBeTruthy();
    expect(screen.getByText('A native build, which this server no longer runs')).toBeTruthy();
    expect(screen.getByText('Friends')).toBeTruthy();
    expect(screen.getByText('Library')).toBeTruthy();
    expect(screen.getByText('v1.2.0 available')).toBeTruthy();
  });

  it('leaves one shelf when its category is picked, and them all again', async () => {
    show();
    await catalogShown();

    press(screen.getByRole('button', { name: 'Playback' }));
    measureEveryBox(document);

    expect(screen.getByText('Trailers')).toBeTruthy();
    expect(screen.queryByText('Torrents')).toBeNull();

    press(screen.getByRole('button', { name: 'All' }));
    await catalogShown();
  });

  it('shows six modules of a long shelf, and the rest once asked', async () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) =>
      catalogRow(`tv.x.${id}`, { name: `Module ${id}`, category: 'downloads' }),
    );
    show({ catalog: catalogOf(many) });
    await tilesShown();
    expect(screen.queryByText('Module g')).toBeNull();

    press(screen.getByRole('button', { name: 'See all' }));
    measureEveryBox(document);

    expect(screen.getByText('Module g')).toBeTruthy();
  });

  it('puts forward the official modules this server lacks, and opens them', async () => {
    const opened: AdminTarget[] = [];
    const front = catalogRow('tv.kroma.mdns', {
      name: 'Discovery',
      tagline: 'Your TV finds this server.',
      category: 'devices',
      official: true,
      author: 'KROMA',
    });
    show({ catalog: catalogOf([front]), opened });

    const cover = await screen.findByRole('button', { name: 'Discovery' });
    expect(cover.textContent).toContain('Your TV finds this server.');
    press(cover);

    expect(opened).toEqual([{ to: '/admin/modules/$id', params: { id: 'tv.kroma.mdns' } }]);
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
    expect(api.fetchInstallPlan).toHaveBeenCalledWith('tv.kroma.torrents', [], {});
    expect(refreshed).toHaveBeenCalledTimes(readings);
  });

  it('says what an update brings', async () => {
    show();
    await tab(/^Installed/);

    expect(screen.getByText('Connects faster.')).toBeTruthy();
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
    expect(screen.getByText('Not running', { exact: false })).toBeTruthy();
    expect(screen.getAllByText('v1.0.0 · Registry')).toHaveLength(1);
    expect(screen.queryByText('No longer offered')).toBeNull();
  });

  it('flags one that no registry offers any more', async () => {
    const origin = { kind: 'registry', installedAt: 0, localBuild: false, official: true } as const;
    show({ modules: [VPN, heldModule('tv.kroma.together', { origin })] });
    await tab(/^Installed/);

    expect(await screen.findAllByText('No longer offered')).toHaveLength(1);
  });

  it('keeps the update of one a search leaves, and hides the ones waiting', async () => {
    show();
    await tab(/^Installed/);
    await screen.findByRole('button', { name: 'Update all' });

    fireEvent.change(screen.getByLabelText('Search modules...'), { target: { value: 'vpn' } });

    expect(await screen.findByText('v1.2.0 available')).toBeTruthy();
    expect(screen.queryByText('Notes')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update all' })).toBeNull();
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
  it('says what the modules let KROMA do, and installs what is missing', async () => {
    const importer = catalogRow('tv.kroma.plex', {
      name: 'Plex',
      contributes: [{ point: 'importer' }],
    });
    show({ catalog: catalogOf([importer]) });
    api.fetchInstallPlan.mockReturnValue(new Promise(() => {}));
    await tab(/^Features/);
    await screen.findByRole('heading', { name: 'What you can add' });
    measureEveryBox(document);

    press(await screen.findByRole('button', { name: 'Install' }));

    await waitFor(() => expect(api.fetchInstallPlan).toHaveBeenCalledWith('tv.kroma.plex', [], {}));
  });

  it('lists the registries the modules come from', async () => {
    show();
    await tab(/^Registries/);

    expect(await screen.findByRole('button', { name: 'Official' })).toBeTruthy();
    expect(screen.queryByLabelText('Search modules...')).toBeNull();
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
    await tab(/^Installed/);

    press(await screen.findByRole('button', { name: 'Update all' }));

    expect(
      await screen.findByText('Asks for more than before, so it waits for you: VPN'),
    ).toBeTruthy();
    expect(api.updateModules).toHaveBeenCalledWith(undefined);
  });

  it('says which update failed and why', async () => {
    show();
    api.updateModules.mockResolvedValue({
      updated: [],
      failed: [
        { id: 'tv.kroma.vpn', error: 'bad checksum' },
        { id: 'tv.gone', error: 'not found' },
      ],
      needsConsent: [],
    });
    await tab(/^Installed/);

    press(await screen.findByRole('button', { name: 'Update all' }));

    expect(await screen.findByText('VPN: bad checksum · tv.gone: not found')).toBeTruthy();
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
    await tab(/^Installed/);

    press(await screen.findByRole('button', { name: /^(Update|Review)$/ }));

    await waitFor(() => expect(api.fetchInstallPlan).toHaveBeenCalledWith('tv.kroma.vpn', [], {}));
    expect(api.updateModules).not.toHaveBeenCalled();
  });
});

describe('the header', () => {
  it('opens the import of a .kmod', async () => {
    show();

    press(await screen.findByRole('button', { name: 'Import .kmod' }));

    expect(await screen.findByRole('dialog', { name: 'Import a module' })).toBeTruthy();
  });
});
