import { ModuleId, StoreVersion } from '@kromatv/client/modules';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = await vi.hoisted(async () => {
  const { moduleApiMock } = await import('#admin/features/modules/module-store.fixture');
  return moduleApiMock();
});

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => api }));

import { Problems } from '#admin/features/modules/module-problems.component';
import type { KnownModule } from '#admin/features/modules/module-relations';
import { catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';
import { ModuleVersions } from '#admin/features/modules/module-versions.component';
import type { ModuleOrigin } from '#admin/shared/module-api/module-api';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

const inputHost = createInputTestHost();
const ID = 'tv.kroma.vpn';

function published(version: string, over: Record<string, unknown> = {}) {
  return StoreVersion.parse({ version, compatible: true, size: 2_000_000, ...over });
}

const TOO_NEW = published('0.6.0', {
  releasedAt: '2026-12-24T10:00:00Z',
  compatible: false,
  refusal: { kind: 'engine', engine: 'server', range: '>=0.2.0', serverVersion: '0.1.41' },
});

function known(origin: Pick<ModuleOrigin, 'held'> = {}): KnownModule {
  return {
    id: ID,
    installed: heldModule(ID, {
      version: '0.4.0',
      origin: { kind: 'registry', installedAt: 0, localBuild: false, official: true, ...origin },
    }),
    entry: catalogRow(ID, { version: '0.5.0', installedVersion: '0.4.0' }),
  };
}

const picked = vi.fn();
const kept = vi.fn();

function show(module: KnownModule = known()) {
  inputHost.render(
    <KitProvider>
      <ConsoleStage>
        <ModuleVersions module={module} onInstall={picked} onKept={kept} />
      </ConsoleStage>
    </KitProvider>,
  );
}

function Said({ of }: Readonly<{ of: KnownModule }>) {
  return (
    <ConsoleStage>
      <Problems failure={null} module={of} unmet={[]} withdrawn={false} />
    </ConsoleStage>
  );
}

const row = (name: string) => screen.findByRole('button', { name: new RegExp(`^v${name}`) });

beforeEach(() => {
  picked.mockReset();
  kept.mockReset();
  api.setModuleHeld.mockReset();
  api.fetchModuleVersions.mockResolvedValue([
    TOO_NEW,
    published('0.5.0', { releasedAt: '2026-12-20T10:00:00Z' }),
    published('0.4.0'),
    published('0.3.0', { compatible: false, refusal: { kind: 'needed', by: ['Remote', 'Roku'] } }),
    published('0.2.0'),
    published('0.1.0', { compatible: false, reason: 'built for another server' }),
  ]);
});

describe('the versions of a module', () => {
  it('installs the version that is pressed', async () => {
    show();

    fireEvent.click(await row('0.5.0'));

    expect(picked).toHaveBeenCalledWith('0.5.0');
  });

  it('dates each one and says what keeps this server from the ones it refuses', async () => {
    show();

    expect(await screen.findByText('December 20, 2026')).toBeTruthy();
    expect(screen.getByText(/^December 24, 2026 · Needs server ≥ 0\.2\.0/)).toBeTruthy();
    expect(screen.getByText("Doesn't work with Remote, Roku")).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^v0\.6\.0/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^v0\.3\.0/ })).toBeNull();
  });

  it('marks the installed one, which is not installed again', async () => {
    show();

    expect(await screen.findByText('Installed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^v0\.4\.0/ })).toBeNull();
  });

  it('shows the older ones on request', async () => {
    show();
    await row('0.5.0');
    expect(screen.queryByText('v0.2.0')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));

    expect(screen.getByText('v0.2.0')).toBeTruthy();
    expect(screen.getByText('built for another server')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('has nothing more to show when they all fit', async () => {
    api.fetchModuleVersions.mockResolvedValue(
      ['0.5.0', '0.4.0', '0.3.0', '0.2.0'].map((v) => published(v)),
    );
    show();

    await row('0.2.0');
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('gives a size only to what can be downloaded', async () => {
    show();

    await row('0.5.0');
    expect(screen.getAllByText(/MB$/)).toHaveLength(1);
  });

  it('says why they cannot be read', async () => {
    api.fetchModuleVersions.mockRejectedValue(new Error('out of reach'));
    show();

    expect(await screen.findByText('This could not be loaded')).toBeTruthy();
  });

  it('has nothing to keep for a module that is not installed', async () => {
    show({ ...known(), installed: undefined });

    await row('0.4.0');
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

describe('keeping the installed version', () => {
  it('asks the server to keep it, then has the page read again', async () => {
    api.setModuleHeld.mockResolvedValue({ id: ModuleId.parse(ID), held: true });
    show();

    fireEvent.click(await screen.findByRole('switch', { name: 'Stay on v0.4.0' }));

    await waitFor(() => expect(kept).toHaveBeenCalled());
    expect(api.setModuleHeld).toHaveBeenCalledWith(ID, true);
  });

  it('lets go of the one that is kept', async () => {
    api.setModuleHeld.mockResolvedValue({ id: ModuleId.parse(ID), held: false });
    show(known({ held: true }));

    const keep = await screen.findByRole('switch', { name: 'Stay on v0.4.0' });
    expect(keep.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(keep);

    await waitFor(() => expect(api.setModuleHeld).toHaveBeenCalledWith(ID, false));
  });

  it('says why it could not be kept', async () => {
    api.setModuleHeld.mockRejectedValue(new Error('disk is read-only'));
    show();

    fireEvent.click(await screen.findByRole('switch', { name: 'Stay on v0.4.0' }));

    expect(await screen.findByText('disk is read-only')).toBeTruthy();
    expect(kept).not.toHaveBeenCalled();
  });

  it('says at the top of the page which version waits', () => {
    const waiting = 'You are staying on v0.4.0. v0.5.0 is available.';

    inputHost.render(<Said of={known()} />);
    expect(screen.queryByText(waiting)).toBeNull();

    inputHost.render(<Said of={known({ held: true })} />);
    expect(screen.getByText(waiting)).toBeTruthy();
  });
});
