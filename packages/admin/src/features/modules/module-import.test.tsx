import type { StoreBundleInspection } from '@kromatv/client/modules';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = await vi.hoisted(async () => {
  const { moduleApiMock } = await import('#admin/features/modules/module-store.fixture');
  return moduleApiMock();
});

vi.mock('#admin/shared/module-api/use-module-api.hook', () => ({ useModuleApi: () => api }));

import { ImportModuleModal } from '#admin/features/modules/module-import.component';
import { catalogOf, OWNER } from '#admin/features/modules/module-store.fixture';
import { useModuleImport } from '#admin/features/modules/use-module-import.hook';
import type { AdminTarget, PickedFile } from '#admin/shared/platform/admin-platform';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

const inputHost = createInputTestHost();

const BUNDLE: StoreBundleInspection = {
  id: 'tv.x.hello',
  name: 'Hello',
  version: '0.2.0',
  author: 'Ada',
  tagline: 'Says hello.',
  widensPermissions: false,
};
const FILE: PickedFile = { name: 'hello.kmod', data: new Blob(['kmod']) };

interface Stage {
  file?: PickedFile | null;
  opened?: AdminTarget[];
  refreshed?: () => void;
}

function show({ file = FILE, opened, refreshed }: Stage = {}) {
  inputHost.render(
    <ConsoleStage
      user={OWNER}
      file={file ?? undefined}
      opened={opened}
      onRefreshModules={refreshed}
    >
      <ImportModuleModal />
    </ConsoleStage>,
  );
  act(() => {
    void ImportModuleModal.call();
  });
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

async function pick() {
  press('Drop a .kmod file here');
  await screen.findByText('Hello');
}

beforeEach(() => {
  api.fetchAdminModules.mockResolvedValue([]);
  api.fetchStoreCatalog.mockResolvedValue(catalogOf([]));
  api.inspectBundle.mockResolvedValue(BUNDLE);
  api.installBundle.mockResolvedValue(undefined);
});

describe('importing a module', () => {
  it('says what the picked file is before it installs it, then leads to its page', async () => {
    const opened: AdminTarget[] = [];
    const refreshed = vi.fn();
    show({ opened, refreshed });

    await pick();
    expect(screen.getByText('Says hello.')).toBeTruthy();
    expect(screen.getByText('Version 0.2.0 · Ada')).toBeTruthy();
    expect(screen.getByText('This file comes from no registry')).toBeTruthy();
    expect(api.installBundle).not.toHaveBeenCalled();
    press('Install');

    expect(await screen.findByText('Hello is installed')).toBeTruthy();
    expect(api.inspectBundle).toHaveBeenCalledWith(FILE.data);
    expect(api.installBundle).toHaveBeenCalledWith(FILE.data);
    await waitFor(() => expect(refreshed).toHaveBeenCalled());
    press('Open');

    expect(opened).toEqual([{ to: '/admin/modules/$id', params: { id: 'tv.x.hello' } }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('takes a file dropped on it', async () => {
    const dropped = new File(['kmod'], 'hello.kmod');
    show();

    fireEvent.drop(screen.getByRole('button', { name: 'Drop a .kmod file here' }), {
      dataTransfer: { files: [dropped] },
    });

    expect(await screen.findByText('Hello')).toBeTruthy();
    expect(api.inspectBundle).toHaveBeenCalledWith(dropped);
  });

  it('goes on waiting for a file when the picker is closed without one', async () => {
    show({ file: null });

    await act(async () => press('Drop a .kmod file here'));

    expect(api.inspectBundle).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Drop a .kmod file here' })).toBeTruthy();
  });

  it('installs nothing before a file is read', () => {
    const { result } = renderHook(() => useModuleImport(vi.fn()));

    act(() => result.current.install());

    expect(api.installBundle).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ stage: 'pick', busy: false, error: null });
  });

  it('says which version it replaces', async () => {
    api.inspectBundle.mockResolvedValue({ ...BUNDLE, installedVersion: '0.1.0' });
    show();

    await pick();

    expect(screen.getByText('Version 0.2.0, replaces 0.1.0 · Ada')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update' })).toBeTruthy();
  });

  it('says why a file cannot be read and takes another', async () => {
    api.inspectBundle.mockRejectedValueOnce(new Error('not a tar'));
    show();
    press('Drop a .kmod file here');

    expect(await screen.findByText('This file is not a KROMA module')).toBeTruthy();
    expect(screen.getByText('not a tar')).toBeTruthy();
    await pick();

    expect(screen.queryByText('not a tar')).toBeNull();
  });

  it('says why the install failed and stays on the module', async () => {
    api.installBundle.mockRejectedValue(new Error('no room left'));
    show();
    await pick();

    press('Install');

    expect(await screen.findByText('no room left')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Install' })).toBeTruthy();
  });

  it('installs nothing when it is cancelled', async () => {
    show();
    await pick();

    press('Cancel');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.installBundle).not.toHaveBeenCalled();
  });
});
