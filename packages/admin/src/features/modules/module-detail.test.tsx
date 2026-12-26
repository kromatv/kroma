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
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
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
const ROUTER = heldModule('tv.x.router', { name: 'Router', consumes: [{ point: 'network' }] });

const CATALOG = catalogOf([
  catalogRow('tv.kroma.vpn', {
    name: 'VPN',
    installedVersion: '1.0.0',
    engines: { server: '0.4.0' },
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
  user?: typeof OWNER | null;
  inBar?: boolean;
}

function show({ id = 'tv.kroma.vpn', opened, user = OWNER, inBar }: Stage = {}) {
  const page = <ModuleDetailScreen id={id} />;
  inputHost.render(
    <KitProvider config={KEYBOARD}>
      <ConsoleStage
        client={answeringClient(ANSWERS)}
        user={user}
        opened={opened}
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

beforeEach(() => {
  windowWidth(1200);
  api.fetchAdminModules.mockResolvedValue([VPN, KEYS, ROUTER]);
  api.fetchStoreCatalog.mockResolvedValue(CATALOG);
});

describe('a module the server holds', () => {
  it('says what it depends on, what it needs and what needs it', async () => {
    show();

    expect(await screen.findByText('tv.kroma.keys@^1.0.0 (disabled)')).toBeTruthy();
    expect(screen.getByText('tv.kroma.gone (optional)')).toBeTruthy();
    expect(screen.getByText('vault (missing)')).toBeTruthy();
    expect(screen.getByText('dns (missing)')).toBeTruthy();
    expect(screen.getByText('Router')).toBeTruthy();
  });

  it('draws the panels the shell has for it under its settings, then its form', async () => {
    show();

    expect(await screen.findByText('Panels of tv.kroma.vpn')).toBeTruthy();
    expect(screen.getAllByText('Settings')).toHaveLength(1);
    expect(await screen.findByDisplayValue('eu')).toBeTruthy();
  });

  it('shows its latest lines and the connections it tried without declaring them', async () => {
    show();

    expect(await screen.findByText('tunnel up', { exact: false })).toBeTruthy();
    expect(
      await screen.findByText('1 attempt outside what this module declared, refused'),
    ).toBeTruthy();
  });

  it('restarts it and says it came back', async () => {
    show();
    api.restartModule.mockResolvedValue({ restarted: true, running: true });

    press(await screen.findByRole('button', { name: 'Restart' }));

    expect(await screen.findByText('Module restarted')).toBeTruthy();
  });

  it('says why it could not restart', async () => {
    show();
    api.restartModule.mockRejectedValue(new Error('it did not come back'));

    press(await screen.findByRole('button', { name: 'Restart' }));

    expect(await screen.findByText('it did not come back')).toBeTruthy();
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
  it('names what it brings and needs, and the add-ons built for it', async () => {
    show({ id: 'tv.kroma.torrents' });

    expect(await screen.findByText('download-client:rqbit')).toBeTruthy();
    expect(screen.getByText('search')).toBeTruthy();
    expect(screen.getByText('tv.kroma.keys (disabled)')).toBeTruthy();
    expect(screen.getByText('Seeder · v1.0.0')).toBeTruthy();
  });

  it('opens its install plan', async () => {
    show({ id: 'tv.kroma.torrents' });
    api.fetchInstallPlan.mockReturnValue(new Promise(() => {}));

    press(await screen.findByRole('button', { name: 'Install' }));

    await waitFor(() => expect(api.fetchInstallPlan).toHaveBeenCalledWith('tv.kroma.torrents', []));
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
