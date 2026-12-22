// @vitest-environment jsdom
import { createAccountStorage, type StoredSession, UserId } from '@kromatv/client/accounts';
import { recordingClient } from '@kromatv/client/test';
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { createStyleTestHost } from '#ui/testing-style';
import { heldOnDevice, useRememberedSession } from './use-remembered-session.hook';

const { renderHook } = createStyleTestHost();
const storage = createAccountStorage();

function account(name: string, serverUrl?: string): StoredSession {
  return {
    serverUrl,
    accessToken: `${name}-access`,
    user: {
      id: UserId.parse(name),
      email: '',
      username: name,
      permissions: [],
      createdAt: '',
      hasPin: false,
    },
  };
}

const ADA = account('ada');
const LEA = account('lea');

function open(start?: typeof heldOnDevice) {
  const { result } = renderHook(() => useRememberedSession(start));
  return {
    held: result,
    device: () => result.current.device,
    names: () => result.current.accounts.map(({ user }) => user.username),
  };
}

beforeEach(() => {
  localStorage.clear();
});

describe('the session and the accounts of a device', () => {
  it('are not read until the caller asks, so the first draw matches a prerendered page', () => {
    storage.saveSession(ADA);
    const { held, device, names } = open();

    expect(held.current.session).toBeNull();
    expect(names()).toEqual([]);
    act(() => device().readAccounts());

    expect(names()).toEqual(['ada']);
    expect(held.current.session).toBeNull();
  });

  it('are there from the first draw when the app starts from the device', () => {
    storage.saveSession(ADA);

    const { held, names } = open(heldOnDevice);

    expect(held.current.session?.accessToken).toBe('ada-access');
    expect(names()).toEqual(['ada']);
  });

  it('take in the account that signs in, first on the list', () => {
    storage.saveSession(ADA);
    const { held, device, names } = open(heldOnDevice);

    act(() => device().remember(LEA));

    expect(held.current.session).toBe(LEA);
    expect(names()).toEqual(['lea', 'ada']);
    expect(storage.loadSession()?.user.username).toBe('lea');
  });

  it('keep every account when the one in use is left', () => {
    storage.saveSession(ADA);
    const { held, device, names } = open(heldOnDevice);

    act(() => device().leave());

    expect(held.current.session).toBeNull();
    expect(names()).toEqual(['ada']);
    expect(storage.loadSession()).toBeNull();
  });

  it('forget an account on the server named, or on every one', () => {
    storage.saveSession(account('ada', 'http://home.test'));
    storage.saveSession(account('ada', 'http://cabin.test'));
    const { held, device } = open(heldOnDevice);
    const servers = () => held.current.accounts.map(({ serverUrl }) => serverUrl);

    act(() => device().forget(ADA.user.id, 'http://home.test'));
    expect(servers()).toEqual(['http://cabin.test']);
    act(() => device().forget(ADA.user.id));

    expect(servers()).toEqual([]);
  });
});

describe('signing out of an account that is gone', () => {
  it('takes its bearer from the client', () => {
    storage.saveSession(ADA);
    const { client } = recordingClient(undefined, { authToken: 'bearer' });
    const { held, device } = open(heldOnDevice);

    act(() => device().signOutOf(client, ({ user }) => user.id === ADA.user.id));

    expect(held.current.session).toBeNull();
    expect(client.hasAuth).toBe(false);
  });

  it('leaves another account in use, bearer included', () => {
    storage.saveSession(ADA);
    const { client } = recordingClient(undefined, { authToken: 'bearer' });
    const { held, device } = open(heldOnDevice);

    act(() => device().signOutOf(client, ({ user }) => user.id === LEA.user.id));

    expect(held.current.session?.user.username).toBe('ada');
    expect(client.sessionToken).toBe('bearer');
  });

  it('does nothing while nobody is signed in', () => {
    const { client } = recordingClient(undefined, { authToken: 'bearer' });
    const { held, device } = open(heldOnDevice);

    act(() => device().signOutOf(client, () => true));

    expect(held.current.session).toBeNull();
    expect(client.sessionToken).toBe('bearer');
  });

  it('needs no server', () => {
    storage.saveSession(ADA);
    const { held, device } = open(heldOnDevice);

    act(() => device().signOutOf(null, () => true));

    expect(held.current.session).toBeNull();
  });
});
