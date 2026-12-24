// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import type { UpdateStatus } from '@kromatv/client/admin';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, type Mock, vi } from 'vitest';
import { AdminPlatformContext } from '#admin/shared/platform/admin-platform';
import { stagePlatform } from '#admin/shared/platform/console.fixture';
import { UpdatesScreen } from '#admin/features/updates/updates.component';

interface Mocks {
  data: UpdateStatus | null;
  allowed: boolean;
  failed: boolean;
  reload: Mock;
  install: Mock;
  check: Mock;
  settings: Mock;
}

const mocks = vi.hoisted((): Mocks => ({
  data: null,
  allowed: true,
  failed: false,
  reload: vi.fn().mockResolvedValue(undefined),
  install: vi.fn().mockResolvedValue(undefined),
  check: vi.fn().mockResolvedValue(undefined),
  settings: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  Denied: () => <span>Denied</span>,
  useCap: () => mocks.allowed,
  usePoll: () => ({ data: mocks.data, failed: mocks.failed, reload: mocks.reload }),
  useAdminHost: () => ({
    client: {
      admin: {
        updates: vi.fn(),
        checkUpdates: mocks.check,
        installUpdate: mocks.install,
        updateSettings: mocks.settings,
      },
    },
  }),
}));
vi.mock('#admin/features/updates/server-restart-dialog.component', () => ({
  ServerRestartDialog: ({
    onClose,
    onRestarted,
  }: {
    onClose: () => void;
    onRestarted: () => void;
  }) => (
    <>
      <button type="button" onClick={onClose}>
        Restart dialog
      </button>
      <button type="button" onClick={onRestarted}>
        Restarted
      </button>
    </>
  ),
}));
const inputHost = createInputTestHost();
const PLATFORM = stagePlatform({});
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  inputHost.clearPressGuard();
  mocks.allowed = true;
  mocks.failed = false;
  mocks.data = {
    version: '0.1.41',
    build: 3599999,
    channel: 'Stable',
    auto: true,
    autoInstall: false,
    available: true,
    checkedAt: '2026-10-29T10:00:00Z',
    error: null,
    latest: {
      version: '0.1.42',
      build: 3600000,
      url: 'https://github.com/kromatv/kroma/releases/tag/v0.1.42',
    },
    installer: { platform: 'docker', ready: true },
    operation: null,
    restartable: false,
  };
});
function patchData(patch: Partial<UpdateStatus>) {
  if (mocks.data) {
    Object.assign(mocks.data, patch);
  }
}

function show(props: Parameters<typeof UpdatesScreen>[0] = {}) {
  inputHost.render(
    <I18nProvider locale="en">
      <AdminPlatformContext value={PLATFORM}>
        <UpdatesScreen {...props} />
      </AdminPlatformContext>
    </I18nProvider>,
  );
}

it('requires a restart confirmation before requesting the exact reviewed build', async () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Update server' }));
  expect(mocks.install).not.toHaveBeenCalled();
  const dialog = await screen.findByRole('dialog');
  expect(dialog.textContent).toContain('every active stream will be interrupted');
  inputHost.clearPressGuard();
  const buttons = screen.getAllByRole('button', { name: 'Update server' });
  const confirm = buttons.at(-1);
  if (!confirm) {
    throw new Error('no confirm button');
  }
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(mocks.install).toHaveBeenCalledWith({
      channel: 'Stable',
      version: '0.1.42',
      build: 3600000,
    }),
  );
});

it('disables installation while the host updater is offline', () => {
  patchData({ installer: { platform: 'docker', ready: false } });
  show();
  expect(screen.getByRole('button', { name: 'Update server' }).getAttribute('aria-disabled')).toBe(
    'true',
  );
  expect(screen.getByText('Host setup required')).toBeTruthy();
});

it('switches channel and checks its feed without installing', async () => {
  show();
  fireEvent.click(screen.getByRole('radio', { name: /Canary/ }));
  await waitFor(() => expect(mocks.settings).toHaveBeenCalledWith({ updateChannel: 'Canary' }));
  await waitFor(() => expect(mocks.check).toHaveBeenCalled());
  expect(mocks.install).not.toHaveBeenCalled();
});

it('retains restart progress while reconnecting and blocks duplicate installs', () => {
  mocks.failed = true;
  patchData({
    operation: {
      id: 'request',
      target: { channel: 'Stable', version: '0.1.42', build: 3600000 },
      phase: 'restarting',
      requestedAt: '2026-10-29T10:01:00Z',
    },
  });
  show();
  expect(screen.getByText('Waiting for your server…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Update server' })).toBeNull();
  expect(screen.getByRole('progressbar', { name: 'Update stages completed' })).toBeTruthy();
  expect(screen.getByText('Step 4 of 5')).toBeTruthy();
});

it('enables automatic installation separately from release checks', async () => {
  show();
  fireEvent.click(screen.getByRole('switch', { name: 'Install automatically when idle' }));
  await waitFor(() => expect(mocks.settings).toHaveBeenCalledWith({ autoInstallUpdates: true }));
  expect(mocks.install).not.toHaveBeenCalled();
});

it('shows backup creation directly in the main update view', () => {
  patchData({
    operation: {
      id: 'backup',
      target: { channel: 'Stable', version: '0.1.42', build: 3600000 },
      phase: 'backing_up',
      requestedAt: '2026-10-29T10:01:00Z',
    },
  });
  show();
  expect(screen.getByText('Step 1 of 5')).toBeTruthy();
  expect(screen.getByText('Updating your server')).toBeTruthy();
  expect(screen.queryByText('An update is ready.')).toBeNull();
});

it.each([
  { width: 390, direction: 'column' },
  { width: 1280, direction: 'row' },
])('stands its actions in a $direction at $width px', ({ width, direction }) => {
  windowWidth(width);
  patchData({ available: true });

  show();

  const actions = screen.getByRole('button', { name: 'Update server' }).parentElement;
  expect(actions && getComputedStyle(actions).flexDirection).toBe(direction);
});

it('does not request updates when the viewer cannot manage settings', () => {
  mocks.allowed = false;
  show();
  expect(screen.getByText('Denied')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Update server' })).toBeNull();
});

it('offers no restart where nothing would start the server again', () => {
  show();
  expect(screen.queryByRole('button', { name: 'Restart server' })).toBeNull();
});

it('asks before restarting a server that can restart itself', () => {
  patchData({ restartable: true });
  show();
  expect(screen.queryByText('Restart dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Restart server' }));
  expect(screen.getByText('Restart dialog')).toBeTruthy();
});

it('offers no restart while an update is being applied', () => {
  patchData({ restartable: true });
  patchData({
    operation: {
      id: 'request',
      target: { channel: 'Stable', version: '0.1.42', build: 3600000 },
      phase: 'installing',
      requestedAt: '2026-10-29T10:01:00Z',
    },
  });
  show({ restartAsked: true });
  expect(screen.queryByRole('button', { name: 'Restart server' })).toBeNull();
  expect(screen.queryByText('Restart dialog')).toBeNull();
});

it('opens the restart the command menu asked for, and forgets the request once closed', () => {
  const closed = vi.fn();
  patchData({ restartable: true });
  show({ restartAsked: true, onRestartClosed: closed });
  expect(closed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Restart dialog'));
  expect(closed).toHaveBeenCalledTimes(1);
});

it('hands the restarted server to the shell', () => {
  const restarted = vi.fn();
  patchData({ restartable: true });

  show({ restartAsked: true, onRestarted: restarted });
  fireEvent.click(screen.getByText('Restarted'));

  expect(restarted).toHaveBeenCalledTimes(1);
});

it('closes the restart once the server is back when the shell has nothing else to do', () => {
  patchData({ restartable: true });
  show();

  fireEvent.click(screen.getByRole('button', { name: 'Restart server' }));
  fireEvent.click(screen.getByText('Restarted'));

  expect(screen.queryByText('Restart dialog')).toBeNull();
});

it('shows one version while there is nothing newer', () => {
  patchData({ available: false });

  show();

  expect(screen.getByText('v0.1.41')).toBeTruthy();
  expect(screen.queryByText('v0.1.42')).toBeNull();
});

it('lays both builds out on a phone', () => {
  windowWidth(390);
  show();

  expect(screen.getByText('v0.1.41')).toBeTruthy();
  expect(screen.getByText('v0.1.42')).toBeTruthy();
  expect(screen.getByRole('radio', { name: /Canary/ })).toBeTruthy();
});

it.each([
  [
    'the feed could not be read',
    { error: 'feed down', available: false },
    'Couldn’t verify the latest release.',
  ],
  [
    'nobody looked yet',
    { checkedAt: null, latest: null, available: false },
    'Let’s see what’s new.',
  ],
] as const)('says so when %s', (_, patch, title) => {
  patchData(patch);

  show();

  expect(screen.getByText(title)).toBeTruthy();
});

it.each([
  ['its reason', 'Disk full', 'Disk full'],
  [
    'a general hint without one',
    null,
    'The request could not be completed. Refresh the release information and check that the host updater is online.',
  ],
] as const)('shows a failed update with %s', (_, message, detail) => {
  patchData({
    available: false,
    operation: {
      id: 'request',
      target: { channel: 'Stable', version: '0.1.42', build: 3600000 },
      phase: 'failed',
      message,
      requestedAt: '2026-10-29T10:01:00Z',
    },
  });

  show();

  expect(screen.getByText('Update failed')).toBeTruthy();
  expect(screen.getByText(detail)).toBeTruthy();
});

it('shows why the server refused a check', async () => {
  mocks.check.mockRejectedValueOnce(
    new KromaApiError(503, 'POST /admin/updates/check failed (503)', { error: 'Feed offline' }),
  );
  show();

  fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));

  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Feed offline');
});
