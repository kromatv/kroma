// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { FolderField, FolderListEditor } from '#admin/shared/folders/folder-field.component';

afterEach(cleanup);

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

const VOLUMES = {
  path: '',
  parent: null,
  entries: [
    { name: 'media', path: '/media' },
    { name: 'backups', path: '/backups' },
  ],
};
const MEDIA = { path: '/media', parent: '', entries: [{ name: 'films', path: '/media/films' }] };
const FILMS = { path: '/media/films', parent: '/media', entries: [] };

const SERVER = {
  'GET /admin/libraries/browse': VOLUMES,
  'GET /admin/libraries/browse?path=%2Fmedia': MEDIA,
  'GET /admin/libraries/browse?path=%2Fmedia%2Ffilms': FILMS,
};

function OneFolder({ start }: Readonly<{ start: string }>) {
  const [folder, setFolder] = useState(start);
  return (
    <FolderField
      value={folder}
      onChange={setFolder}
      placeholder="Pick one"
      onClear={() => setFolder('')}
    />
  );
}

function ManyFolders({ start }: Readonly<{ start: string[] }>) {
  const [folders, setFolders] = useState(start);
  return <FolderListEditor folders={folders} onChange={setFolders} />;
}

function stage(field: ReactNode) {
  inputHost.render(
    <ConsoleStage client={answeringClient(SERVER)}>
      <KitProvider config={KEYBOARD}>{field}</KitProvider>
    </ConsoleStage>,
  );
}

function tap(element: Element | undefined) {
  inputHost.clearPressGuard();
  if (element) {
    fireEvent.click(element);
  }
}

function press(name: string) {
  tap(screen.getAllByRole('button', { name }).at(-1));
}

async function open(name: string) {
  const named = await screen.findAllByText(name);
  tap(named.at(-1));
}

describe('a single folder field', () => {
  it('browses the server from its volumes and keeps the folder chosen', async () => {
    stage(<OneFolder start="" />);

    tap(screen.getByText('Pick one'));
    expect(await screen.findByText('Volumes')).toBeTruthy();
    await open('media');
    await open('films');
    expect(await screen.findByText('No subfolders')).toBeTruthy();
    press('Use this folder');

    await waitFor(() => expect(screen.queryByText('Volumes')).toBeNull());
    expect(screen.getByText('/media/films')).toBeTruthy();
  });

  it('climbs back to the parent folder', async () => {
    stage(<OneFolder start="/media/films" />);

    press('Change folder');
    await screen.findByText('No subfolders');
    press('Parent folder');

    expect(await screen.findByText('films')).toBeTruthy();
  });

  it('forgets the folder when it is cleared', async () => {
    stage(<OneFolder start="/media" />);

    press('Remove folder');

    expect(await screen.findByText('Pick one')).toBeTruthy();
  });

  it('closes the browser without a change when it is cancelled', async () => {
    stage(<OneFolder start="/media" />);

    press('Change folder');
    await screen.findByText('films');
    press('Cancel');

    await waitFor(() => expect(screen.queryByText('films')).toBeNull());
    expect(screen.getByText('/media')).toBeTruthy();
  });
});

describe('a list of folders', () => {
  it('adds a folder at the end', async () => {
    stage(<ManyFolders start={['/media']} />);

    tap(screen.getByText('Add a folder'));
    await open('backups');
    press('Use this folder');

    expect(await screen.findByText('/backups')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Remove folder' })).toHaveLength(2);
  });

  it('replaces the folder that was changed', async () => {
    stage(<ManyFolders start={['/media', '/backups']} />);

    tap(screen.getAllByRole('button', { name: 'Change folder' })[0]);
    await open('films');
    press('Use this folder');

    expect(await screen.findByText('/media/films')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Remove folder' })).toHaveLength(2);
  });

  it('holds a folder chosen twice only once', async () => {
    stage(<ManyFolders start={['/media', '/backups']} />);

    tap(screen.getAllByRole('button', { name: 'Change folder' })[1]);
    await waitFor(() => expect(screen.getAllByText('media')).toHaveLength(2));
    await open('media');
    await screen.findByText('films');
    press('Use this folder');

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Remove folder' })).toHaveLength(1),
    );
  });

  it('drops a folder from the list', async () => {
    stage(<ManyFolders start={['/media', '/backups']} />);

    tap(screen.getAllByRole('button', { name: 'Remove folder' })[0]);

    await waitFor(() => expect(screen.queryByText('/media')).toBeNull());
    expect(screen.getByText('/backups')).toBeTruthy();
  });
});
