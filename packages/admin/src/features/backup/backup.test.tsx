import { type Permission, User } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PickedFile } from '#admin/shared/platform/admin-platform';
import { backupJob } from '#admin/features/backup/backup-job.fixture';
import { BackupScreen } from '#admin/features/backup/backup.component';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleModalHosts } from '#admin/app/console-provider.component';

const inputHost = createInputTestHost();

const signedIn = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

const KEYBOARD = { entry: { physicalKeyboard: true } };
const OWNER: readonly Permission[] = ['settings.manage', 'users.manage'];
const EXPORT = 'GET /admin/backup/export';
const RESTORE = 'POST /admin/backup/import';
const PREVIEW = 'POST /admin/backup/import/preview';
const PLAIN: PickedFile = { name: 'kroma-backup.kroma', data: new Blob(['PK\u0003\u0004']) };
const LOCKED: PickedFile = { name: 'locked.kroma', data: new Blob(['KROMABK1\nsecret']) };

interface Stage {
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
  file?: PickedFile;
  saved?: PickedFile[];
}

function console({ answers = {}, permissions = OWNER, file, saved }: Stage = {}) {
  const heard: string[] = [];
  const client = answeringClient(
    {
      'GET /admin/backup/schedule': { enabled: false, folder: '/data', chosen: false, keep: 7 },
      'GET /admin/jobs/backup.save': backupJob(null),
      [EXPORT]: new Response('PK', { headers: { 'content-type': 'application/zip' } }),
      [RESTORE]: { imported: { users: 3 }, rescanStarted: true },
      [PREVIEW]: { removedLibraries: [] },
      ...answers,
    },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client} user={signedIn(permissions)} file={file} saved={saved}>
      <KitProvider config={KEYBOARD}>
        <BackupScreen />
        <ConsoleModalHosts />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function tap(element: Element | undefined) {
  if (element) {
    fireEvent.click(element);
  }
}

function press(name: string | RegExp) {
  tap(screen.getAllByRole('button', { name }).at(-1));
}

function choose(name: string) {
  tap(screen.getAllByRole('switch', { name }).at(-1));
}

describe('the backup page', () => {
  it('warns what a backup holds and offers the export and the import', async () => {
    console();

    expect(await screen.findByText(/Without a password, a backup holds credentials/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export a backup' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Import a backup' })).toBeTruthy();
  });

  it('keeps the export and the import from an owner who does not manage accounts', () => {
    console({ permissions: ['settings.manage'] });

    expect(screen.queryByRole('button', { name: 'Export a backup' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import a backup' })).toBeNull();
  });

  it('turns away an account that cannot change the settings', () => {
    const heard = console({ permissions: ['reports.manage'] });

    expect(screen.queryByText('Backup & migration')).toBeNull();
    expect(heard).toEqual([]);
  });
});

describe('an export', () => {
  it('is kept on the device under the day it was made', async () => {
    const saved: PickedFile[] = [];
    const heard = console({ saved });

    press('Export a backup');
    press('Export');

    await waitFor(() => expect(saved.map((file) => file.name)).toHaveLength(1));
    expect(saved[0]?.name).toMatch(/^kroma-backup-\d{4}-\d{2}-\d{2}\.kroma$/);
    expect(heard).toContain(EXPORT);
    await waitFor(() => expect(screen.queryByText(/Strongly recommended/)).toBeNull());
  });

  it('asks for a password once it is to be encrypted', async () => {
    console();

    press('Export a backup');
    choose('Encrypt with a password');

    expect(await screen.findByText('Encryption password')).toBeTruthy();
  });

  it('stays open when no folder was chosen for it', async () => {
    const heard = console();

    press('Export a backup');
    press('Export');

    await waitFor(() => expect(heard).toContain(EXPORT));
    expect(screen.getByText(/Strongly recommended/)).toBeTruthy();
  });

  it('says why the server could not make it', async () => {
    console({
      answers: { [EXPORT]: Response.json({ error: 'The disk is full' }, { status: 500 }) },
    });

    press('Export a backup');
    press('Export');

    expect(await screen.findByText('The disk is full')).toBeTruthy();
  });
});

describe('an import', () => {
  it('restores the file picked and says what it restored', async () => {
    const heard = console({ file: PLAIN });

    press('Import a backup');
    expect(await screen.findByDisplayValue('kroma-backup.kroma')).toBeTruthy();
    press('Restore');

    expect(await screen.findByText(/Backup imported \(3 accounts\)/)).toBeTruthy();
    expect(heard).toContain(RESTORE);
    expect(heard).not.toContain(PREVIEW);
    expect(screen.queryByText(/data was not restored/)).toBeNull();
  });

  it('names the modules whose data is still only in the backup', async () => {
    const leftOut = ['tv.kroma.torrents', 'tv.kroma.indexers'];
    console({
      file: PLAIN,
      answers: { [RESTORE]: { imported: {}, leftOut, rescanStarted: true } },
    });

    press('Import a backup');
    await screen.findByDisplayValue('kroma-backup.kroma');
    press('Restore');

    expect(
      await screen.findByText(
        'Modules whose data was not restored: tv.kroma.torrents, tv.kroma.indexers',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Install the modules this server is missing/)).toBeTruthy();
    expect(screen.getByText(/Backup imported \(0 accounts\)/)).toBeTruthy();
  });

  it('asks for the password of an encrypted backup', async () => {
    console({ file: LOCKED });

    press('Import a backup');

    expect(
      await screen.findByText('This backup is encrypted. Enter its password to restore it.'),
    ).toBeTruthy();
  });

  it('shows the libraries a reset removes before it restores', async () => {
    const heard = console({
      file: PLAIN,
      answers: { [PREVIEW]: { removedLibraries: [{ id: 'l-1', name: 'Films' }] } },
    });

    press('Import a backup');
    await screen.findByDisplayValue('kroma-backup.kroma');
    choose('Reset before restoring');
    press('Restore');
    expect(await screen.findByText('Films')).toBeTruthy();
    expect(heard).not.toContain(RESTORE);
    press('Restore and remove');

    expect(await screen.findByText(/Backup imported/)).toBeTruthy();
  });

  it('opens nothing when no file was picked', async () => {
    console();

    press('Import a backup');

    await waitFor(() => expect(screen.queryByText('File')).toBeNull());
  });
});
