import { StorePlan } from '@kromatv/client/modules';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Frame = { type: string } & Record<string, unknown>;

const sockets = vi.hoisted(() => {
  const listeners: ((frame: Frame) => void)[] = [];
  return { hear: listeners };
});

const api = await vi.hoisted(async () => {
  const { moduleApiMock } = await import('#admin/features/modules/module-store.fixture');
  return moduleApiMock();
});

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => api }));

vi.mock('@kromatv/client/events', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/client/events')>()),
  KromaEvents: class {
    connect = vi.fn();
    close = vi.fn();
    constructor(_base: string, opts: { onEvent: (frame: Frame) => void }) {
      sockets.hear.push(opts.onEvent);
    }
  },
}));

import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { DataTooNewError } from '#admin/shared/module-api/module-api';
import { InstallModal } from '#admin/features/modules/module-install.component';
import { ModuleOpsProvider } from '#admin/features/modules/module-ops-provider.component';
import { catalogOf } from '#admin/features/modules/module-store.fixture';

const inputHost = createInputTestHost();
const TORRENTS = 'tv.kroma.torrents';

const PLAN = StorePlan.parse({
  requested: TORRENTS,
  modules: [
    { id: 'tv.kroma.indexer', name: 'Indexers', version: '0.1.0', size: 1000, requested: false },
    { id: TORRENTS, name: 'Torrents', version: '0.1.5', size: 4000, requested: true },
  ],
  optional: [],
  missing: [],
  totalSize: 5000,
});

function open(version?: string) {
  inputHost.render(
    <ConsoleStage>
      <ModuleOpsProvider>
        <InstallModal />
      </ModuleOpsProvider>
    </ConsoleStage>,
  );
  act(() => {
    void InstallModal.call({ id: TORRENTS, version });
  });
}

function hear(frame: Frame) {
  act(() => {
    for (const listener of sockets.hear) {
      listener(frame);
    }
  });
}

async function confirm() {
  await screen.findByText('Indexers');
  const run = await screen.findByRole('button', { name: 'Install' });
  fireEvent.click(run);
}

beforeEach(() => {
  sockets.hear.length = 0;
  api.fetchAdminModules.mockResolvedValue([]);
  api.fetchStoreCatalog.mockResolvedValue(catalogOf([]));
  api.fetchInstallPlan.mockResolvedValue(PLAN);
});

describe('the install dialog', () => {
  it('asks the server for the install plan as soon as it opens', async () => {
    api.fetchInstallPlan.mockReturnValue(new Promise(() => {}));
    open();

    await waitFor(() => expect(api.fetchInstallPlan).toHaveBeenCalledWith(TORRENTS, [], {}));
  });

  it('follows each module of the plan while the install runs', async () => {
    api.installById.mockReturnValue(new Promise(() => {}));
    open();
    await confirm();
    hear({
      type: 'module.op.started',
      op: 'op1',
      kind: 'install',
      requested: TORRENTS,
      modules: [{ id: 'tv.kroma.indexer', name: 'Indexers', size: 1000 }],
    });
    hear({
      type: 'module.op.progress',
      op: 'op1',
      id: 'tv.kroma.indexer',
      phase: 'download',
      received: 500,
      total: 1000,
    });

    expect(await screen.findByText('Downloading · 50%')).toBeTruthy();
    expect(screen.getByText('Waiting')).toBeTruthy();
    expect(api.installById).toHaveBeenCalledWith(TORRENTS, [], {});
  });

  it('asks for the plan again with the add-on picked, and keeps offering it', async () => {
    const indexer = { id: 'tv.kroma.vpn', name: 'VPN', version: '1.0.0', size: 10 };
    const offering = { ...PLAN, optional: [{ ...indexer, suggested: false }] };
    api.fetchInstallPlan
      .mockResolvedValueOnce(StorePlan.parse(offering))
      .mockResolvedValueOnce(PLAN);
    open();

    fireEvent.click(await screen.findByRole('checkbox', { name: /VPN/ }));

    await waitFor(() =>
      expect(api.fetchInstallPlan).toHaveBeenLastCalledWith(TORRENTS, ['tv.kroma.vpn'], {}),
    );
    expect(await screen.findByRole('checkbox', { name: /VPN/ })).toBeTruthy();
  });

  it('says why there is no plan', async () => {
    api.fetchInstallPlan.mockRejectedValue(new Error('no such module'));
    open();

    expect(await screen.findByText('no such module')).toBeTruthy();
  });

  it.each([
    ['by its name', 'Torrents', [{ id: TORRENTS, name: 'Torrents' }]],
    ['by its id when the server lists it under none', TORRENTS, []],
  ])('says the module is installed once the server answers, %s', async (_how, name, installed) => {
    api.installById.mockResolvedValue({ op: 'op1', requested: TORRENTS, installed });
    open();
    await confirm();

    expect(await screen.findByText(`${name} is installed and running.`)).toBeTruthy();
  });

  it('says which version an update starts from', async () => {
    const modules = PLAN.modules.map((module) => ({ ...module, installedVersion: '0.0.9' }));
    api.fetchInstallPlan.mockResolvedValue({ ...PLAN, modules });
    open();

    expect(await screen.findByText('Update from v0.0.9')).toBeTruthy();
    expect(screen.getByText('Required, updated from v0.0.9')).toBeTruthy();
  });

  it('says why the install failed', async () => {
    api.installById.mockRejectedValue(new Error('install failed: checksum mismatch'));
    open();
    await confirm();

    expect(await screen.findByText('checksum mismatch')).toBeTruthy();
    expect(screen.getByText('Install failed')).toBeTruthy();
  });
});

const BACK = StorePlan.parse({
  ...PLAN,
  held: true,
  modules: [
    {
      id: TORRENTS,
      name: 'Torrents',
      version: '0.1.2',
      installedVersion: '0.1.5',
      goesBack: true,
      requested: true,
    },
  ],
});
const REPORT = {
  op: 'op1',
  requested: TORRENTS,
  installed: [{ id: TORRENTS, name: 'Torrents' }],
};
function tooNew(copiedAt: number | null): DataTooNewError {
  return new DataTooNewError({ error: 'a later version upgraded it', kind: 'data', copiedAt });
}

async function goBack() {
  open('0.1.2');
  fireEvent.click(await screen.findByRole('button', { name: 'Go back to this version' }));
}

describe('going back to an earlier version', () => {
  beforeEach(() => {
    api.fetchInstallPlan.mockResolvedValue(BACK);
    api.installById.mockReset();
  });

  it('names the version, what it replaces, and that it will be kept', async () => {
    open('0.1.2');

    expect(await screen.findByText('Go back to Torrents 0.1.2')).toBeTruthy();
    expect(screen.getByText('Replaces v0.1.5')).toBeTruthy();
    expect(screen.getByText(/^The module will stay on this version/)).toBeTruthy();
    expect(api.fetchInstallPlan).toHaveBeenLastCalledWith(TORRENTS, [], { version: '0.1.2' });
  });

  it('asks about the data that version cannot read, then puts the copy back', async () => {
    api.installById.mockRejectedValueOnce(tooNew(1_798_200_000)).mockResolvedValueOnce(REPORT);
    await goBack();

    expect(await screen.findByText(/put back the copy of December 25, 2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Put the copy back' }));

    expect(await screen.findByText('Torrents is installed and running.')).toBeTruthy();
    expect(api.installById.mock.calls).toEqual([
      [TORRENTS, [], { version: '0.1.2' }],
      [TORRENTS, [], { version: '0.1.2', rewindsData: true }],
    ]);
  });

  it('says that the module starts with nothing when no copy was kept', async () => {
    api.installById.mockRejectedValueOnce(tooNew(null));
    await goBack();

    expect(await screen.findByText(/there is no earlier copy/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start with no data' })).toBeTruthy();
  });
});
