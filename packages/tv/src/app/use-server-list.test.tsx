// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useServerList } from '#tv/app/use-server-list.hook';

const NAS = { url: 'http://nas.local', name: 'Home', lastUsedAt: 1 };
const CABIN = { url: 'http://cabin.local', name: null, lastUsedAt: 2 };

const stored = vi.hoisted(() => ({
  loadSession: vi.fn(),
  saveServer: vi.fn(),
  forgetServer: vi.fn(),
  initialServers: vi.fn(),
}));

vi.mock('@kromatv/ui', () => ({ useAccountStorage: () => stored }));
vi.mock('@kromatv/ui/device-store', () => ({ useDeviceStore: () => null }));
vi.mock('#tv/shared/server', () => ({ initialServers: stored.initialServers }));

beforeEach(() => {
  vi.resetAllMocks();
  stored.loadSession.mockReturnValue(null);
  stored.initialServers.mockReturnValue([NAS, CABIN]);
});

const list = () => renderHook(() => useServerList()).result;

describe('the servers a television knows', () => {
  it('starts on the first one, under its name', () => {
    const result = list();

    expect(result.current).toMatchObject({
      servers: [NAS, CABIN],
      activeServerUrl: NAS.url,
      activeServerName: 'Home',
    });
  });

  it('starts on the one of the remembered session, saved or not', () => {
    stored.loadSession.mockReturnValue({ serverUrl: 'http://gone.local' });

    const result = list();

    expect(result.current.activeServerUrl).toBe('http://gone.local');
    expect(result.current.activeServerName).toBe('gone.local');
  });

  it('starts on none when it knows none', () => {
    stored.initialServers.mockReturnValue([]);

    const result = list();

    expect(result.current.activeServerUrl).toBeNull();
    expect(result.current.activeServerName).toBeNull();
  });

  it('saves a server that is added, and moves to it', () => {
    stored.initialServers.mockReturnValue([NAS]);
    stored.saveServer.mockReturnValue([CABIN, NAS]);
    const result = list();

    act(() => result.current.addServer('http://cabin.local/', 'Cabin'));

    expect(stored.saveServer).toHaveBeenCalledWith({ url: 'http://cabin.local/', name: 'Cabin' });
    expect(result.current.servers).toEqual([CABIN, NAS]);
    expect(result.current.activeServerUrl).toBe('http://cabin.local');
  });

  it('stays the same list when it moves to the server it is on', () => {
    const result = list();
    const before = result.current;

    act(() => result.current.setActiveServer('http://nas.local/'));

    expect(result.current).toBe(before);
  });

  it('moves to the first one left when the one it is on is forgotten', () => {
    const result = list();

    act(() => result.current.forgetServer('http://nas.local/'));

    expect(stored.forgetServer).toHaveBeenCalledWith('http://nas.local');
    expect(result.current).toMatchObject({ servers: [CABIN], activeServerUrl: CABIN.url });
  });

  it('stays where it is when another is forgotten', () => {
    stored.loadSession.mockReturnValue({ serverUrl: CABIN.url });
    stored.initialServers.mockReturnValue([{ ...NAS, url: 'http://attic.local' }, NAS, CABIN]);
    const result = list();

    act(() => result.current.forgetServer(NAS.url));

    expect(result.current.servers).toHaveLength(2);
    expect(result.current.activeServerUrl).toBe(CABIN.url);
  });

  it('is on none once the last is forgotten', () => {
    stored.initialServers.mockReturnValue([NAS]);
    const result = list();

    act(() => result.current.forgetServer(NAS.url));

    expect(result.current).toMatchObject({
      servers: [],
      activeServerUrl: null,
      activeServerName: null,
    });
  });
});
