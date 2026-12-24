// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { ConsoleModalHosts } from '#admin/app/console-provider.component';
import { LibrariesScreen } from '#admin/features/libraries/libraries.component';

beforeEach(() => windowWidth(1280));

afterEach(() => {
  cleanup();
  windowWidth(0);
});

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

const FILMS = {
  id: 'l-1',
  name: 'Films',
  kind: 'film',
  folders: ['/volume1/films'],
  itemCount: 42,
  sizeBytes: 3e12,
  lastScan: '2026-12-10T08:00:00Z',
  autoScan: true,
};

const SERIES = {
  ...FILMS,
  id: 'l-2',
  name: 'Series',
  kind: 'shows',
  folders: [],
  itemCount: 0,
  sizeBytes: 0,
  lastScan: null,
  autoScan: false,
};

const VOLUMES = { path: '', parent: null, entries: [{ name: 'media', path: '/media' }] };
const MEDIA = { path: '/media', parent: '', entries: [] };

interface Shelf {
  libraries?: readonly unknown[];
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
}

function shelf({
  libraries = [FILMS, SERIES],
  answers = {},
  permissions = ['library.manage'],
}: Shelf = {}) {
  const heard: string[] = [];
  const client = answeringClient(
    {
      'GET /admin/libraries': { libraries },
      'GET /admin/libraries/browse': VOLUMES,
      'GET /admin/libraries/browse?path=%2Fmedia': MEDIA,
      ...answers,
    },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client} user={signedIn(permissions)}>
      <KitProvider config={KEYBOARD}>
        <LibrariesScreen />
        <ConsoleModalHosts />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function tap(element: Element | undefined) {
  inputHost.clearPressGuard();
  if (element) {
    fireEvent.click(element);
  }
}

function press(name: string | RegExp) {
  tap(screen.getAllByRole('button', { name }).at(-1));
}

async function shown() {
  await waitFor(() => {
    measureEveryBox(document);
    expect(screen.getByText('Films')).toBeTruthy();
  });
}

async function managing(name: string) {
  await shown();
  tap(screen.getAllByRole('button', { name: 'Manage' })[0]);
  return screen.findByText(`Manage "${name}"`);
}

async function browseToMedia() {
  tap(await screen.findByText('media'));
  await screen.findByText('/media');
  press('Use this folder');
}

describe('the libraries page', () => {
  it('shows each library with its kind, size, last scan and folders', async () => {
    shelf();
    await shown();

    expect(screen.getByText('Series')).toBeTruthy();
    expect(screen.getByText('/volume1/films')).toBeTruthy();
    expect(screen.getByText('Auto scan')).toBeTruthy();
    expect(screen.getByText('No folders configured.')).toBeTruthy();
    expect(screen.getAllByText('Last scan')).toHaveLength(2);
  });

  it('says so when there is no library, with one button to add the first', async () => {
    shelf({ libraries: [] });

    expect(await screen.findByText('No libraries yet')).toBeTruthy();
    expect(screen.getByText('Add one to start a scan.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add a library' })).toHaveLength(1);
  });

  it('turns away an account that cannot manage libraries', () => {
    const heard = shelf({ permissions: ['reports.manage'] });

    expect(screen.queryByText('Libraries')).toBeNull();
    expect(heard).toEqual([]);
  });

  it('scans a library from its card', async () => {
    const heard = shelf({ answers: { 'POST /admin/libraries/l-1/scan': {} } });
    await shown();

    tap(screen.getAllByRole('button', { name: 'Scan' })[0]);

    await waitFor(() => expect(heard).toContain('POST /admin/libraries/l-1/scan'));
    expect(screen.getByText('Scanning…')).toBeTruthy();
  });
});

describe('a new library', () => {
  it('is created with its name and the folder chosen on the server', async () => {
    const heard = shelf({ answers: { 'POST /admin/libraries': { id: 'l-3' } } });
    await shown();

    press('Add a library');
    fireEvent.change(await screen.findByPlaceholderText('Movies'), {
      target: { value: 'Concerts' },
    });
    tap(screen.getByText('Choose a folder'));
    await browseToMedia();
    press('Create');

    await waitFor(() => expect(heard).toContain('POST /admin/libraries'));
    await waitFor(() => expect(screen.queryByText('First folder')).toBeNull());
  });

  it('says why the server would not create it', async () => {
    const refused = Response.json({ error: 'That folder is already scanned' }, { status: 409 });
    shelf({ answers: { 'POST /admin/libraries': refused } });
    await shown();

    press('Add a library');
    fireEvent.change(await screen.findByPlaceholderText('Movies'), {
      target: { value: 'Films again' },
    });
    press('Create');

    expect(await screen.findByText('That folder is already scanned')).toBeTruthy();
    expect(screen.getByText('First folder')).toBeTruthy();
  });

  it('waits for a name before it can be created', async () => {
    const heard = shelf();
    await shown();

    press('Add a library');
    await screen.findByText('First folder');
    press('Create');

    expect(heard).not.toContain('POST /admin/libraries');
  });
});

describe('a library opened to manage', () => {
  it('saves the new name and folders', async () => {
    const heard = shelf({ answers: { 'PATCH /admin/libraries/l-1': {} } });
    await managing('Films');

    fireEvent.change(screen.getByDisplayValue('Films'), { target: { value: 'Movies' } });
    tap(screen.getByRole('combobox', { name: /^Library type/ }));
    tap(screen.getByRole('option', { name: 'Mixed' }));
    press('Add a folder');
    await browseToMedia();
    press('Save');

    await waitFor(() => expect(heard).toContain('PATCH /admin/libraries/l-1'));
  });

  it('drops a folder from its list', async () => {
    shelf();
    await managing('Films');

    press('Remove folder');

    await waitFor(() => expect(screen.getAllByText('/volume1/films')).toHaveLength(1));
  });

  it('deletes the library once the owner confirms it', async () => {
    const heard = shelf({ answers: { 'DELETE /admin/libraries/l-1': {} } });
    await managing('Films');

    press('Delete library');
    await screen.findByText('Delete the library "Films"?');
    press('Delete');

    await waitFor(() => expect(heard).toContain('DELETE /admin/libraries/l-1'));
  });

  it('keeps the library when the owner thinks better of it', async () => {
    const heard = shelf();
    await managing('Films');

    press('Delete library');
    await screen.findByText('Delete the library "Films"?');
    press('Cancel');

    await waitFor(() => expect(screen.queryByText('Delete the library "Films"?')).toBeNull());
    expect(heard).not.toContain('DELETE /admin/libraries/l-1');
  });
});

describe('the libraries on a phone', () => {
  beforeEach(() => windowWidth(390));

  it('are a row each, with what they hold and their size', async () => {
    shelf();

    const row = await screen.findByRole('button', { name: 'Films' });

    expect(row.textContent).toContain('Movies · 42 items · 2.7 TB');
    expect(screen.queryByRole('button', { name: 'Scan' })).toBeNull();
  });

  it('are scanned from where they are managed', async () => {
    const heard = shelf({ answers: { 'POST /admin/libraries/l-1/scan': {} } });
    tap(await screen.findByRole('button', { name: 'Films' }));
    await screen.findByText('Manage "Films"');

    press('Scan');

    await waitFor(() => expect(heard).toContain('POST /admin/libraries/l-1/scan'));
  });
});
