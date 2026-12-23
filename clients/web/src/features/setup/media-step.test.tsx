// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import { AdminFsList } from '@kromatv/client/admin';
import { AdminLibrary } from '@kromatv/client/library';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaStep } from './media-step.component';
import type { ScanFeed } from './scan-feed';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { canPress, press, showStep } from './setup-screen.fixture';

const START = 'Start the scan';
const ASKED = 'Where is your media?';
const ARRIVING = 'Your library is arriving';
const REFUSED =
  'This folder could not be added. Check that the server can read it, then try again.';
const FEED: ScanFeed = { found: 4, matched: 1, phase: 'matching', posters: [] };

const library = { list: vi.fn(), create: vi.fn(), delete: vi.fn(), browse: vi.fn() };
const onBack = vi.fn();
const onContinue = vi.fn();

let held: AdminLibrary[];

function libraryOf(over: Partial<AdminLibrary>): AdminLibrary {
  return AdminLibrary.parse({
    id: 'films',
    name: 'Films',
    kind: 'film',
    folders: ['/srv/media/video/films'],
    itemCount: 0,
    sizeBytes: 0,
    lastScan: null,
    autoScan: true,
    ...over,
  });
}

const DEMO = libraryOf({ name: 'Demo', demo: true });
const FILMS = libraryOf({});

function show() {
  return showStep(<MediaStep feed={FEED} onBack={onBack} onContinue={onContinue} />, {
    server: { library },
  });
}

async function chooseFolder(name: string) {
  await press('Add a folder');
  await press(name);
  await press('Use this folder');
}

beforeEach(() => {
  held = [];
  onBack.mockReset();
  onContinue.mockReset();
  library.list.mockReset().mockImplementation(async () => ({ libraries: held }));
  library.create.mockReset().mockImplementation(async ({ name, folders }) => {
    held = [...held, libraryOf({ name, folders })];
  });
  library.delete.mockReset().mockImplementation(async () => {
    held = [];
  });
  library.browse.mockReset().mockResolvedValue(
    AdminFsList.parse({
      path: '',
      parent: null,
      entries: [
        { name: 'films', path: '/films' },
        { name: 'shows', path: '/shows' },
      ],
    }),
  );
});

describe('a server with no media yet', () => {
  it('shows nothing until it says which libraries it holds', async () => {
    library.list.mockReturnValue(pendingAnswer().promise);

    await show();

    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks where the media is, though it shows the demo titles', async () => {
    held = [DEMO];

    await show();

    expect(screen.getByRole('heading', { name: ASKED })).toBeTruthy();
    expect(
      screen.getByText(
        'Choose the folders that hold your films and shows. The scan only reads them.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Each folder becomes a library. KROMA works out whether it holds films or shows.',
      ),
    ).toBeTruthy();
    expect(canPress(START)).toBe(false);
  });

  it('can be left with no folder, forward or back', async () => {
    await show();

    await press('Skip this step');
    await press('Back');

    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(library.create).not.toHaveBeenCalled();
  });

  it('makes a library of each folder, named after it, one after the other', async () => {
    const first = pendingAnswer();
    library.create.mockReturnValueOnce(first.promise);
    await show();
    await chooseFolder('films');
    await chooseFolder('shows');

    await press(START);

    expect(library.create.mock.calls).toEqual([[{ name: 'films', folders: ['/films'] }]]);
    expect(screen.getByRole('button', { name: START }).getAttribute('aria-busy')).toBe('true');

    held = [FILMS];
    first.answer(undefined);

    await vi.waitFor(() => expect(screen.getByRole('heading', { name: ARRIVING })).toBeTruthy());
    expect(library.create).toHaveBeenLastCalledWith({ name: 'shows', folders: ['/shows'] });
    expect(library.create).toHaveBeenCalledTimes(2);
    expect(onContinue).not.toHaveBeenCalled();
  });

  it.each([
    {
      reason: new KromaApiError(400, 'refused', { error: 'No such folder.' }),
      said: 'No such folder.',
    },
    { reason: new Error('offline'), said: REFUSED },
  ])('keeps the folders and says "$said" when one is refused', async ({ reason, said }) => {
    library.create.mockRejectedValue(reason);
    await show();
    await chooseFolder('films');
    await chooseFolder('shows');

    await press(START);

    expect(screen.getByText(said)).toBeTruthy();
    expect(library.create).toHaveBeenCalledTimes(1);
    expect(screen.getByText('/films')).toBeTruthy();
    expect(canPress(START)).toBe(true);
  });
});

describe('a server whose library is arriving', () => {
  beforeEach(() => {
    held = [DEMO, FILMS];
  });

  it('shows the scan and the libraries somebody added, with their folders cut short', async () => {
    held = [DEMO, libraryOf({ folders: ['/srv/media/video/films', '/films'] })];

    await show();

    expect(screen.getByRole('heading', { name: ARRIVING })).toBeTruthy();
    expect(
      screen.getByText('The scan runs in the background. You can go on, it does not stop.'),
    ).toBeTruthy();
    expect(screen.getByText('1 of 4 matched')).toBeTruthy();
    expect(screen.getByText('Films')).toBeTruthy();
    expect(screen.getByText('…/media/video/films, /films')).toBeTruthy();
    expect(screen.queryByText('Demo')).toBeNull();
    expect(
      screen.getByText('Removing a folder takes it out of KROMA. No file is deleted.'),
    ).toBeTruthy();
  });

  it('lets the owner go on or back while the scan runs', async () => {
    await show();

    await press('Continue');
    await press('Back');

    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('takes a library out, and asks where the media is once none is left', async () => {
    await show();

    await press('Remove Films');

    expect(library.delete).toHaveBeenCalledExactlyOnceWith('films');
    await vi.waitFor(() => expect(screen.getByRole('heading', { name: ASKED })).toBeTruthy());
  });

  it('keeps a library the server did not take out, and says why', async () => {
    library.delete.mockRejectedValue(
      new KromaApiError(500, 'broken', { error: 'The disk is full' }),
    );
    await show();

    await press('Remove Films');

    expect(library.list).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Films')).toBeTruthy();
    expect(screen.getByText('The disk is full')).toBeTruthy();
  });

  it('takes another folder, then shows the library again', async () => {
    await show();

    await press('Add another folder');

    expect(screen.getByRole('heading', { name: ASKED })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skip this step' })).toBeNull();

    await chooseFolder('shows');
    await press(START);

    await vi.waitFor(() => expect(screen.getByText('shows')).toBeTruthy());
    expect(screen.getByRole('heading', { name: ARRIVING })).toBeTruthy();
  });

  it('goes back to the library, not to the step before, when no folder is added after all', async () => {
    await show();
    await press('Add another folder');

    await press('Back');

    expect(screen.getByRole('heading', { name: ARRIVING })).toBeTruthy();
    expect(onBack).not.toHaveBeenCalled();
  });
});
