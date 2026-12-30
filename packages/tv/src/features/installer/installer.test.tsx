import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Installer } from './installer.component';
import type {
  AppsPlace,
  InstallerEnd,
  InstallerHost,
  InstallerPictures,
  InstallOutcome,
} from './types';

const picture = { uri: 'picture.webp' };
const three = { hello: picture, busy: picture, ready: picture };
const PICTURES: InstallerPictures = { rooms: three, kromies: three, streaks: picture };

const stage = createInputTestHost();
const install = vi.fn<() => Promise<InstallOutcome>>();
const finish = vi.fn<(end: InstallerEnd) => void>();

const show = (place: AppsPlace = 'startMenu', host?: Partial<InstallerHost>) =>
  stage.render(
    onScreen(
      <Installer
        host={{ canOpenOnce: false, install, finish, ...host }}
        pictures={PICTURES}
        place={place}
      />,
      { remote: true },
    ),
  );

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const pressEnter = () => {
  fireEvent.keyDown(document, { key: 'Enter' });
  fireEvent.keyUp(document, { key: 'Enter' });
};

const settle = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function installWith(outcome: InstallOutcome) {
  install.mockResolvedValueOnce(outcome);
  press('Install KROMA');
  await settle(3000);
}

beforeEach(() => {
  vi.useFakeTimers();
  install.mockReset();
  finish.mockReset();
});

describe('the installer', () => {
  it('waits for a yes before it installs anything', () => {
    show();

    expect(screen.getByText(/Your films\./)).toBeTruthy();
    expect(install).not.toHaveBeenCalled();

    press('Close');

    expect(finish).toHaveBeenCalledExactlyOnceWith('close');
  });

  it('opens the app as it is only where it runs without being installed', () => {
    show('applicationsMenu', { canOpenOnce: true });

    press('Open without installing');

    expect(finish).toHaveBeenCalledExactlyOnceWith('openOnce');
  });

  it('cannot be closed while it installs, however fast that is', async () => {
    show();
    install.mockResolvedValueOnce('installed');

    press('Install KROMA');
    await settle(1000);

    expect(screen.getByText('Installing KROMA')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it.each([
    ['startMenu', 'You will find it in the Start menu and on your desktop.'],
    ['applicationsMenu', 'You will find it in the applications menu.'],
    ['applicationsFolder', 'You will find it in your Applications folder.'],
  ] as const)('says where the app is and opens it: %s', async (place, note) => {
    show(place);

    await installWith('installed');

    expect(screen.getByText('KROMA is ready')).toBeTruthy();
    expect(screen.getByText(note)).toBeTruthy();

    press('Open KROMA');

    expect(finish).toHaveBeenCalledExactlyOnceWith('open');
  });

  it('installs the app and opens it with Enter alone', async () => {
    show();
    install.mockResolvedValueOnce('installed');
    await settle(100);

    pressEnter();
    await settle(3000);

    expect(screen.getByText('KROMA is ready')).toBeTruthy();

    pressEnter();

    expect(finish).toHaveBeenCalledExactlyOnceWith('open');
  });

  it('tries again with Enter alone', async () => {
    show();
    await installWith('failed');
    install.mockResolvedValueOnce('installed');

    pressEnter();
    await settle(3000);

    expect(screen.getByText('KROMA is ready')).toBeTruthy();
  });

  it.each([
    ['addedToSteam', /In Game Mode/],
    ['missingInSteam', /choose Add to Steam/],
  ] as const)('says how the app is in Steam: %s', async (outcome, note) => {
    show('applicationsMenu');

    await installWith(outcome);

    expect(screen.getByText('KROMA is ready')).toBeTruthy();
    expect(screen.getByText(note)).toBeTruthy();
  });

  it.each([
    ['refused', /Windows needs your permission/],
    ['failed', /room left on the disk/],
  ] as const)('says what went wrong and tries again: %s', async (outcome, note) => {
    show();
    await installWith(outcome);

    expect(screen.getByText('KROMA could not be installed')).toBeTruthy();
    expect(screen.getByText(note)).toBeTruthy();

    install.mockResolvedValueOnce('installed');
    press('Try again');
    await settle(3000);

    expect(screen.getByText('KROMA is ready')).toBeTruthy();
  });

  it('takes an installation that breaks for one that failed', async () => {
    show();
    install.mockRejectedValueOnce(new Error('no disk'));

    press('Install KROMA');
    await settle(3000);

    expect(screen.getByText('KROMA could not be installed')).toBeTruthy();
  });
});
