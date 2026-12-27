import { UNDECLARED_RULE } from '@kromatv/client/network';
import { ModuleId } from '@kromatv/client/modules';
import { ConfirmHost, KitProvider, Text } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = await vi.hoisted(async () => {
  const { moduleApiMock } = await import('#admin/features/modules/module-store.fixture');
  return moduleApiMock();
});

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => api }));

import type { AdminTarget, ModulePanelsProps } from '#admin/shared/platform/admin-platform';
import { BarDrawsBack } from '#admin/shared/platform/admin-platform.fixture';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { UninstallConflictError } from '#admin/shared/module-api/module-api';
import { ModuleDetailScreen } from '#admin/features/modules/module-detail.component';
import { OpProgress } from '#admin/features/modules/module-detail-sections.component';
import { InstallModal } from '#admin/features/modules/module-install.component';
import {
  catalogOf,
  catalogRow,
  heldModule,
  OWNER,
} from '#admin/features/modules/module-store.fixture';
import { RULES_VIEW, flowOf } from '#admin/shared/network/network.fixture';

const inputHost = createInputTestHost();
const KEYBOARD = { entry: { physicalKeyboard: true } };

const VPN = heldModule('tv.kroma.vpn', {
  name: 'VPN',
  dependencies: { 'tv.kroma.keys': '^1.0.0' },
  optionalDependencies: { 'tv.kroma.gone': '*' },
  consumes: [{ point: 'tv.kroma.keys/vault' }, { point: 'dns' }],
  contributes: [{ point: 'network', id: 'wireguard' }],
  config: [{ key: 'region', label: 'Region', type: 'string' }],
});
const KEYS = heldModule('tv.kroma.keys', {
  name: 'Keys',
  enabled: false,
  contributes: [{ point: 'tv.kroma.keys/vault' }],
});
const SOURCE = {
  author: 'KROMA',
  license: 'AGPL-3.0-or-later',
  repository: 'https://github.com/kromatv/kroma',
  homepage: 'https://kroma.tv',
};
const ROUTER = heldModule('tv.x.router', { name: 'Router', consumes: [{ point: 'network' }] });

const CATALOG = catalogOf([
  catalogRow('tv.kroma.vpn', {
    name: 'VPN',
    installedVersion: '1.0.0',
    tagline: 'Your downloads, out of sight.',
    engines: { server: '0.4.0' },
    news: {
      '2026-11-10': 'Pick a country.',
      '2026-12-01': 'Fits a phone.',
      '2026-12-26': 'Connects faster.',
    },
    ...SOURCE,
  }),
  catalogRow('tv.kroma.torrents', {
    name: 'Torrents',
    dependencies: { 'tv.kroma.keys': '*' },
    contributes: [{ point: 'tv.kroma.torrents/download-client', id: 'rqbit' }],
    consumes: [{ point: 'tv.kroma.indexer/search' }],
  }),
  catalogRow('tv.x.seeder', { name: 'Seeder', dependencies: { 'tv.kroma.torrents': '*' } }),
]);

const ANSWERS = {
  'GET /admin/logs': {
    entries: [
      { seq: 1, ts: 1, level: 'INFO', target: 'vpn', source: 'tv.kroma.vpn', message: 'tunnel up' },
    ],
    sources: ['tv.kroma.vpn'],
  },
  'GET /admin/network/flows': {
    flows: [flowOf({ caller: 'tv.kroma.vpn', rule: UNDECLARED_RULE })],
    total: 1,
  },
  'GET /admin/network/rules': RULES_VIEW,
  'GET /admin/network/summary': {
    since: 0,
    totals: { flows: 0, blocked: 0, bytesIn: 0, bytesOut: 0 },
    rows: [],
  },
  'GET /admin/modules/tv.kroma.vpn/config': {
    fields: [{ key: 'region', label: 'Region', type: 'string' }],
    values: { region: 'eu' },
    secrets: {},
  },
};

function Panels({ moduleId, heading }: Readonly<ModulePanelsProps>) {
  return (
    <>
      {heading}
      <Text>{`Panels of ${moduleId}`}</Text>
    </>
  );
}

interface Stage {
  id?: string;
  opened?: AdminTarget[];
  pages?: string[];
  user?: typeof OWNER | null;
  inBar?: boolean;
}

function show({ id = 'tv.kroma.vpn', opened, pages, user = OWNER, inBar }: Stage = {}) {
  const page = <ModuleDetailScreen id={id} />;
  inputHost.render(
    <KitProvider config={KEYBOARD}>
      <ConsoleStage
        client={answeringClient(ANSWERS)}
        user={user}
        opened={opened}
        pages={pages}
        modulePanels={Panels}
      >
        <ConfirmHost>
          {inBar ? <BarDrawsBack>{page}</BarDrawsBack> : page}
          <InstallModal />
        </ConfirmHost>
      </ConsoleStage>
    </KitProvider>,
  );
}

function press(element: Element) {
  fireEvent.click(element);
}

function confirmation(name: string): Element {
  const all = screen.getAllByRole('button', { name });
  const last = all.at(-1);
  if (!last) {
    throw new Error(`no ${name} button`);
  }
  return last;
}

async function tilesShown() {
  await screen.findByText('About this module');
  measureEveryBox(document);
}

async function managed(stage?: Stage) {
  show(stage);
  press(await screen.findByRole('tab', { name: 'Manage' }));
}

beforeEach(() => {
  windowWidth(1200);
  api.fetchAdminModules.mockResolvedValue([VPN, KEYS, ROUTER]);
  api.fetchStoreCatalog.mockResolvedValue(CATALOG);
});

describe('a module the server holds', () => {
  it('names the modules it needs, saying which are missing, and those that use it', async () => {
    api.fetchAdminModules.mockResolvedValue([
      { ...VPN, dependencies: { 'tv.kroma.keys': '^1.0.0', 'tv.kroma.gone': '*' } },
      KEYS,
      ROUTER,
    ]);
    show();
    await tilesShown();

    expect(screen.getByText('Needs these modules')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Keys' }).textContent).toContain('Disabled');
    expect(screen.getByRole('button', { name: 'tv.kroma.gone' }).textContent).toContain('Missing');
    expect(screen.getByText('Used by')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Router' })).toBeTruthy();
  });

  it('opens the page of a module it goes with', async () => {
    const opened: AdminTarget[] = [];
    show({ opened });
    await tilesShown();

    press(screen.getByRole('button', { name: 'Router' }));

    expect(opened).toEqual([{ to: '/admin/modules/$id', params: { id: 'tv.x.router' } }]);
  });

  it('says in its head what it is for, who made it and where it comes from', async () => {
    show();

    expect(await screen.findByText('Your downloads, out of sight.')).toBeTruthy();
    expect(screen.getAllByText('KROMA').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Official').length).toBeGreaterThan(0);
    expect(screen.getByText('AGPL-3.0-or-later')).toBeTruthy();
    expect(screen.getByText('tv.kroma.vpn')).toBeTruthy();
  });

  it('tells the last two changes, and the ones before on request', async () => {
    show();

    expect(await screen.findByText('Connects faster.')).toBeTruthy();
    expect(screen.getByText('December 26, 2026')).toBeTruthy();
    expect(screen.queryByText('Pick a country.')).toBeNull();

    press(screen.getByRole('button', { name: 'See all' }));

    expect(screen.getByText('Pick a country.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'See all' })).toBeNull();
  });

  it('says nothing of changes for a module that tells of none', async () => {
    show({ id: 'tv.x.seeder' });

    await screen.findByText('Seeder');
    expect(screen.queryByText("What's new")).toBeNull();
  });

  it('leads to its source, its site, its bug reports and its licence', async () => {
    const pages: string[] = [];
    show({ pages });

    await screen.findByRole('button', { name: 'Source code' });
    for (const name of ['Source code', 'Website', 'Report a problem', 'Read the license']) {
      press(screen.getByRole('button', { name }));
    }

    expect(pages).toEqual([
      'https://github.com/kromatv/kroma',
      'https://kroma.tv',
      'https://github.com/kromatv/kroma/issues',
      'https://spdx.org/licenses/AGPL-3.0-or-later.html',
    ]);
  });

  it('draws the panels the shell has for it under its settings, then its form', async () => {
    await managed();

    expect(await screen.findByText('Panels of tv.kroma.vpn')).toBeTruthy();
    expect(screen.getAllByText('Settings')).toHaveLength(1);
    expect(await screen.findByDisplayValue('eu')).toBeTruthy();
  });

  it('shows its latest lines and the connections it tried without declaring them', async () => {
    await managed();

    expect(await screen.findByText('tunnel up', { exact: false })).toBeTruthy();
    expect(
      await screen.findByText('1 attempt outside what this module declared, refused'),
    ).toBeTruthy();
  });

  it.each([
    ['Module restarted', async () => ({ restarted: true, running: true })],
    ['it did not come back', () => Promise.reject(new Error('it did not come back'))],
  ])('restarts it and says "%s"', async (said, restart) => {
    await managed();
    api.restartModule.mockImplementation(restart);

    press(await screen.findByRole('button', { name: 'Restart' }));

    expect(await screen.findByText(said)).toBeTruthy();
  });

  it.each([
    ['held, that runs nothing there', [heldModule('tv.x.codecs', { hasSidecar: false })]],
    ['offered, that runs inside another module', []],
  ])('says nothing of the access of a library %s', async (_name, held) => {
    api.fetchAdminModules.mockResolvedValue(held);
    api.fetchStoreCatalog.mockResolvedValue(
      catalogOf([catalogRow('tv.x.codecs', { library: true })]),
    );
    show({ id: 'tv.x.codecs' });

    expect(await screen.findByRole('link', { name: 'Modules' })).toBeTruthy();
    expect(screen.queryByText('Security')).toBeNull();
  });

  it('says that no registry offers it any more, and that it can go', async () => {
    const origin = { kind: 'registry', installedAt: 0, localBuild: false, official: true } as const;
    api.fetchAdminModules.mockResolvedValue([heldModule('tv.kroma.together', { origin })]);
    show({ id: 'tv.kroma.together' });

    expect(await screen.findByText(/^No registry offers this module any more/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Uninstall' })).toBeTruthy();
  });

  it('switches it off', async () => {
    show();
    api.setModuleEnabled.mockResolvedValue({ id: ModuleId.parse('tv.kroma.vpn'), enabled: false });

    press(await screen.findByRole('switch', { name: 'VPN' }));

    await waitFor(() => expect(api.setModuleEnabled).toHaveBeenCalledWith('tv.kroma.vpn', false));
  });

  it('removes it anyway once told what depends on it, then goes back to the list', async () => {
    const opened: AdminTarget[] = [];
    show({ opened });
    api.uninstallModule
      .mockRejectedValueOnce(new UninstallConflictError('held', ['tv.x.router']))
      .mockResolvedValueOnce(undefined);

    press(await screen.findByRole('button', { name: 'Uninstall' }));
    press(confirmation('Uninstall'));
    press(await screen.findByRole('button', { name: 'Uninstall anyway' }));

    await waitFor(() => expect(opened).toEqual([{ to: '/admin/modules' }]));
    expect(api.uninstallModule.mock.calls).toEqual([
      ['tv.kroma.vpn', false],
      ['tv.kroma.vpn', true],
    ]);
  });

  it('says why an uninstall failed', async () => {
    show();
    api.uninstallModule.mockRejectedValue(new Error('disk is read-only'));

    press(await screen.findByRole('button', { name: 'Uninstall' }));
    press(confirmation('Uninstall'));

    expect(await screen.findByText('disk is read-only')).toBeTruthy();
  });
});

describe('the way back from a module', () => {
  it('leads to the list from its own header', async () => {
    show();

    const back = await screen.findByRole('link', { name: 'Modules' });

    expect(back.getAttribute('href')).toBe('/admin/modules');
  });

  it('is left to a shell that draws it in its bar', async () => {
    show({ inBar: true });

    await screen.findByRole('button', { name: 'Uninstall' });

    expect(screen.queryByRole('link', { name: 'Modules' })).toBeNull();
    expect(screen.getAllByText('VPN').length).toBeGreaterThan(0);
  });
});

describe('a module only the catalog offers', () => {
  it('names what it needs and the add-ons made for it, with nothing to manage', async () => {
    show({ id: 'tv.kroma.torrents' });
    await tilesShown();

    expect(screen.getByRole('button', { name: 'Keys' }).textContent).toContain('Disabled');
    expect(screen.getByText('Available add-ons')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Seeder' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Manage' })).toBeNull();
  });

  it('shows the pictures of its pages, each of which opens large', async () => {
    const screenshots = { en: ['/api/images/module/s/one', '/api/images/module/s/two'] };
    const modules = CATALOG.modules.map((entry) => ({ ...entry, screenshots }));
    api.fetchStoreCatalog.mockResolvedValue({ ...CATALOG, modules });
    show({ id: 'tv.kroma.torrents' });

    press(await screen.findByRole('button', { name: 'Screenshot 2 of 2' }));

    expect(screen.getByRole('dialog').textContent).toContain('2 / 2');
  });

  it('draws no link for a module that names no source', async () => {
    show({ id: 'tv.kroma.torrents' });
    await tilesShown();

    expect(screen.queryByText('Links')).toBeNull();
  });

  it('opens its install plan', async () => {
    show({ id: 'tv.kroma.torrents' });
    api.fetchInstallPlan.mockReturnValue(new Promise(() => {}));

    press(await screen.findByRole('button', { name: 'Install' }));

    await waitFor(() =>
      expect(api.fetchInstallPlan).toHaveBeenCalledWith('tv.kroma.torrents', [], {}),
    );
  });
});

describe('a module nobody knows', () => {
  it('waits for both lists before saying so', async () => {
    api.fetchStoreCatalog.mockReturnValue(new Promise(() => {}));
    show({ id: 'tv.x.nobody' });

    await waitFor(() => expect(api.fetchStoreCatalog).toHaveBeenCalled());

    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Back' })).toBeNull();
  });

  it('says it is not found, with the way back to the list', async () => {
    show({ id: 'tv.x.nobody' });

    const back = await screen.findByRole('link', { name: 'Back' });

    expect(back.getAttribute('href')).toBe('/admin/modules');
  });

  it('is kept from an account that may not manage the server', () => {
    show({ user: null });

    expect(api.fetchAdminModules).not.toHaveBeenCalled();
  });
});

describe('a module an operation is working on', () => {
  it('shows the phase it is at and how far it came', () => {
    render(
      <ConsoleStage>
        <OpProgress
          op={{ id: ModuleId.parse('tv.kroma.vpn'), phase: 'download', received: 5, total: 10 }}
        />
      </ConsoleStage>,
    );

    expect(screen.getByText('Downloading')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
  });
});
