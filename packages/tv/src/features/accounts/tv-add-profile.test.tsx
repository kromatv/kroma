// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connection } from '#tv/shared/providers/connection';
import { answering, hasFocus, NAS, openStage, press, remote } from './account-stage.fixture';
import { TvAddProfile } from './tv-add-profile.component';

const HOME = 'https://home.example.net';

const open = (connection: Partial<Connection> = {}) =>
  openStage({
    screens: { addProfile: TvAddProfile },
    enter: (nav) => nav.go('addProfile'),
    connection,
  });

beforeEach(() => {
  vi.useFakeTimers();
  answering({});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

describe('choosing the server of a new profile', () => {
  it('looks for servers on the network once, as it opens', async () => {
    const discover = vi.fn();
    const { connect } = await open({ discover });

    await connect({ discover, discovered: [NAS] });

    expect(discover).toHaveBeenCalledOnce();
  });

  it('stops looking once the screen is left', async () => {
    const stop = vi.fn();
    await open({ discover: () => stop });

    await remote('Escape');

    expect(stop).toHaveBeenCalledOnce();
  });

  it('opens on the first server, the ones found nearby before the saved ones', async () => {
    await open({
      discovered: [`${NAS}/`],
      servers: [{ url: HOME, name: 'Home', lastUsedAt: 1 }],
    });

    expect(
      screen.getAllByText(/port 4040|home\.example\.net/).map((row) => row.textContent),
    ).toEqual(['nas · port 4040', 'home.example.net']);
    expect(hasFocus(/nas/)).toBe(true);
  });

  it('marks as new only a found server that is not saved', async () => {
    await open({
      discovered: [NAS, HOME],
      servers: [{ url: HOME, name: 'Home', lastUsedAt: 1 }],
    });

    expect(screen.getAllByText('new')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'nas' }).textContent).toContain('new');
  });

  it('names a server as it names itself, then as it was saved', async () => {
    answering({ [NAS]: { name: 'Salon' } });

    await open({
      servers: [
        { url: NAS, name: 'Old name', lastUsedAt: 2 },
        { url: HOME, name: 'Home', lastUsedAt: 1 },
      ],
    });

    expect(screen.getByText('Salon')).toBeTruthy();
    expect(screen.getByText('Home')).toBeTruthy();
  });

  it('shows an address it cannot read as it is', async () => {
    await open({ servers: [{ url: 'nas', name: null, lastUsedAt: 1 }] });

    expect(screen.getAllByText('nas')).toHaveLength(2);
  });

  it('keeps the name a server gave itself and goes on to Quick Connect', async () => {
    const addServer = vi.fn();
    answering({ [NAS]: { name: 'Salon' } });
    await open({ addServer, servers: [{ url: NAS, name: 'Old name', lastUsedAt: 1 }] });

    await press(/Salon/);

    expect(addServer).toHaveBeenCalledExactlyOnceWith(NAS, 'Salon');
    expect(screen.getByText('screen:quick')).toBeTruthy();
  });

  it('keeps the saved name of a server that does not answer', async () => {
    const addServer = vi.fn();
    await open({ addServer, servers: [{ url: NAS, name: 'Old name', lastUsedAt: 1 }] });

    await press(/Old name/);

    expect(addServer).toHaveBeenCalledExactlyOnceWith(NAS, 'Old name');
  });

  it('opens on adding by hand while no server is known', async () => {
    await open({ discovering: true });

    expect(hasFocus(/Add manually/)).toBe(true);
    expect(screen.queryByRole('button', { name: /nas/ })).toBeNull();
  });

  it('adds a server by hand from its own row', async () => {
    await open();

    await press(/Add manually/);

    expect(screen.getByText('screen:connect')).toBeTruthy();
  });

  it('returns to the picker on Back', async () => {
    await open();

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });
});
