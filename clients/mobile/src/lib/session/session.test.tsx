import type { User } from '@kromatv/client/accounts';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MobileAccount } from '#mobile/lib/storage';
import {
  asked,
  holdBack,
  makeClient,
  person,
  resetServers,
  sentTo,
  serve,
} from './home-servers.fixture';

vi.mock('#mobile/lib/device', () => ({ makeClient }));
vi.mock(
  'expo-file-system/legacy',
  async () => (await import('#mobile/lib/offline/fake-disk.fixture')).fakeFileSystem,
);
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }] }));
vi.mock(
  'expo-secure-store',
  async () => (await import('#mobile/lib/keychain.fixture')).secureStore,
);

const { SessionProvider, useClient, useSession } = await import('./index');
const { keychain, resetKeychain } = await import('#mobile/lib/keychain.fixture');
const {
  isBiometricLockEnabled,
  setBiometricLockEnabled,
  loadAccounts,
  loadActive,
  loadServers,
  savePinBehindBiometrics,
  saveAccounts,
  saveActive,
  saveServers,
} = await import('#mobile/lib/storage');
const { keepOfflinePin, knowsOfflinePin } = await import('#mobile/lib/offline/offline-pin');

const ATTIC = 'https://attic';
const CABIN = 'https://cabin';
const HEALTH = {
  status: 'ok',
  version: '1.0.0',
  ffprobe: true,
  libraries: 1,
  items: 2,
  shows: 3,
};

const account = (user: User, serverUrl = ATTIC): MobileAccount => ({
  serverUrl,
  accessToken: `${user.id}-access`,
  user,
});

const known = (url: string) => ({ url, lastUsedAt: 1 });

const signInOf = (user: User) => ({
  accessToken: `${user.id}-access`,
  token: `${user.id}-bearer`,
  user,
});

const names = (accounts: MobileAccount[]) => accounts.map(({ user }) => user.username);

function Screen() {
  return <p>{`behind ${useClient().baseUrl}`}</p>;
}

function BehindTheGate() {
  return useSession().status === 'signedIn' ? <Screen /> : null;
}

async function phone() {
  const { result } = renderHook(() => useSession(), { wrapper: SessionProvider });
  await waitFor(() => expect(result.current.status).not.toBe('booting'));
  return result;
}

async function phoneOf(user: User) {
  const session = await phone();
  act(() => session.current.adopt(ATTIC, signInOf(user)));
  return session;
}

const mia = person('mia');
const leo = person('leo');

beforeEach(() => {
  resetServers();
  resetKeychain();
});

const signedIn = (session: Awaited<ReturnType<typeof phone>>) =>
  waitFor(() => expect(session.current.client?.hasAuth).toBe(true));

const signedOut = (session: Awaited<ReturnType<typeof phone>>) =>
  waitFor(() => expect(session.current.status).toBe('signedOut'));

describe('a session', () => {
  it('is only there inside its provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useSession())).toThrow('useSession outside SessionProvider');
  });

  it('has no client for a screen before anybody signed in', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useClient(), { wrapper: SessionProvider })).toThrow(
      'useClient before sign-in',
    );
  });
});

describe('starting the app', () => {
  beforeEach(async () => {
    await saveAccounts([account(leo), account(mia)]);
    await saveActive({ serverUrl: ATTIC, userId: 'mia' });
  });

  it('opens on the profile used last before its server signed it in', async () => {
    const answer = holdBack(`POST ${ATTIC}/auth/token`);

    const session = await phone();
    const { status, user, client } = session.current;
    const hadAuth = client?.hasAuth;
    await act(async () => answer({ json: { token: 'fresh', user: mia } }));
    await signedIn(session);

    expect({ status, name: user?.username, hadAuth }).toEqual({
      status: 'signedIn',
      name: 'mia',
      hadAuth: false,
    });
    expect(session.current.client).toBe(client);
    expect(client?.sessionToken).toBe('fresh');
  });

  it('asks nothing without a bearer before the server signed it in', async () => {
    serve(`GET ${ATTIC}/auth/me`, { json: { user: mia } });
    const answer = holdBack(`POST ${ATTIC}/auth/token`);
    const session = await phone();

    const page = session.current.client?.accounts.me();
    await act(async () => {
      answer({ json: { token: 'fresh', user: mia } });
      await page;
    });

    expect(asked.filter(({ call }) => call === `GET ${ATTIC}/auth/me`)).toMatchObject([
      { authorization: 'Bearer fresh' },
    ]);
  });

  it('shows and remembers who the server says they are now', async () => {
    const renamed = person('mia', { username: 'Mia the second' });
    serve(`POST ${ATTIC}/auth/token`, { json: { token: 'fresh', user: renamed } });

    const session = await phone();

    await waitFor(() => expect(session.current.user?.username).toBe('Mia the second'));
    expect(names(session.current.accounts)).toEqual(['Mia the second', 'leo']);
  });

  it('stays on what the phone kept while the server is out of reach', async () => {
    const session = await phone();
    await waitFor(() => expect(sentTo(`POST ${ATTIC}/auth/token`)).toHaveLength(1));

    expect(session.current.status).toBe('signedIn');
    expect(session.current.user?.username).toBe('mia');
    expect(session.current.client?.hasAuth).toBe(false);
  });

  it.each([429, 502])('stays open when the server answers %i', async (status) => {
    serve(`POST ${ATTIC}/auth/token`, { status });

    const session = await phone();
    await act(async () => {
      await session.current.client?.session.exchangeUnderway();
    });

    expect(session.current.status).toBe('signedIn');
    expect(names(session.current.accounts)).toEqual(['mia', 'leo']);
  });

  it('forgets a profile whose credential the server ended, and says whose', async () => {
    serve(`POST ${ATTIC}/auth/token`, { status: 401, json: { tokenInvalid: true } });

    const session = await phone();
    await signedOut(session);

    expect(names(session.current.accounts)).toEqual(['leo']);
    expect(session.current.expired?.username).toBe('mia');
    expect(session.current.serverUrl).toBe(ATTIC);
    expect(await loadActive()).toBeNull();
  });

  it('has nobody expired any more once somebody came in', async () => {
    serve(`POST ${ATTIC}/auth/token`, { status: 401, json: { tokenInvalid: true } });
    const session = await phone();
    await signedOut(session);

    act(() => session.current.adopt(ATTIC, signInOf(leo)));

    expect(session.current.expired).toBeNull();
  });

  it('goes back to the profiles when this one got a PIN, and remembers it has one', async () => {
    serve(`POST ${ATTIC}/auth/token`, { status: 401, json: { pinRequired: true } });

    const session = await phone();
    await signedOut(session);

    expect(session.current.expired).toBeNull();
    expect(session.current.accounts.map(({ user }) => [user.username, user.hasPin])).toEqual([
      ['mia', true],
      ['leo', false],
    ]);
  });
});

describe('connecting to a server', () => {
  it('chooses the server that answered and remembers the name it gave', async () => {
    serve('GET http://attic.local/health', { json: { ...HEALTH, name: 'Attic' } });
    const session = await phone();

    await act(() => session.current.connect('attic.local/'));

    expect(session.current.serverUrl).toBe('http://attic.local');
    expect(session.current.servers).toMatchObject([{ url: 'http://attic.local', name: 'Attic' }]);
    expect(await loadServers()).toMatchObject([{ url: 'http://attic.local', name: 'Attic' }]);
  });

  it('keeps the server chosen before when nothing answers', async () => {
    const session = await phone();
    act(() => session.current.selectServer(ATTIC));

    await expect(act(() => session.current.connect('nowhere'))).rejects.toThrow(
      'Network request failed',
    );

    expect(session.current.serverUrl).toBe(ATTIC);
    expect(session.current.servers).toEqual([]);
  });

  it('asks in the language the app speaks', async () => {
    serve(`GET ${ATTIC}/health`, { json: HEALTH });
    const session = await phone();
    act(() => session.current.setRequestLocale('fr'));

    await act(() => session.current.connect(ATTIC));

    expect(session.current.requestLocale()).toBe('fr');
    expect(asked.map(({ locale }) => locale)).toEqual(['fr']);
  });

  it('takes the name given to a server it knows', async () => {
    serve(`GET ${ATTIC}/health`, { json: HEALTH });
    const session = await phone();
    await act(() => session.current.connect(ATTIC));

    act(() => session.current.renameServer(ATTIC, 'Under the roof'));

    expect(session.current.servers).toMatchObject([{ url: ATTIC, name: 'Under the roof' }]);
  });
});

describe('signing in', () => {
  it('opens the session and remembers who came in, and where', async () => {
    const session = await phoneOf(mia);

    expect(session.current.status).toBe('signedIn');
    expect(session.current.user).toEqual(mia);
    expect(names(await loadAccounts())).toEqual(['mia']);
    expect(await loadActive()).toEqual({ serverUrl: ATTIC, userId: 'mia' });
    expect(session.current.servers).toMatchObject([{ url: ATTIC }]);
  });

  it('takes the session a sign-in made another way returned, media ticket included', async () => {
    const session = await phone();

    act(() => session.current.adopt(ATTIC, { ...signInOf(mia), mediaTicket: 'ticket' }));

    expect(session.current.serverUrl).toBe(ATTIC);
    expect(session.current.client?.sessionToken).toBe('mia-bearer');
    expect(session.current.client?.session.sessionMediaTicket()).toBe('ticket');
  });

  it('hands the screens behind it their client', async () => {
    const seen = renderHook(() => useSession(), {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
        <SessionProvider>
          <BehindTheGate />
          {children}
        </SessionProvider>
      ),
    }).result;
    await waitFor(() => expect(seen.current.status).toBe('signedOut'));

    act(() => seen.current.adopt(ATTIC, signInOf(mia)));

    expect(screen.getByText(`behind ${ATTIC}`)).toBeTruthy();
  });

  it('puts the one who came in last at the head of the accounts, once', async () => {
    const session = await phoneOf(mia);
    act(() => session.current.adopt(ATTIC, signInOf(leo)));

    act(() => session.current.adopt(ATTIC, signInOf(mia)));

    expect(names(session.current.accounts)).toEqual(['mia', 'leo']);
  });
});

describe('opening another remembered profile', () => {
  it('spends its credential and its PIN on its own server', async () => {
    const lodge = 'https://lodge';
    serve(`POST ${lodge}/auth/token`, {
      json: { token: 'fresh', mediaTicket: 'ticket', user: leo },
    });
    const session = await phoneOf(mia);

    await act(() => session.current.switchAccount(account(leo, lodge), '1234'));

    expect(sentTo(`POST ${lodge}/auth/token`)).toEqual([
      { accessToken: 'leo-access', pin: '1234' },
    ]);
    expect(session.current.user?.username).toBe('leo');
    expect(session.current.serverUrl).toBe(lodge);
    expect(session.current.client?.baseUrl).toBe(lodge);
    expect(session.current.client?.session.sessionMediaTicket()).toBe('ticket');
  });

  it('keeps the one signed in when the PIN is refused', async () => {
    serve(`POST ${ATTIC}/auth/token`, { status: 401, json: { pinRequired: true } });
    const session = await phoneOf(mia);

    await expect(act(() => session.current.switchAccount(account(leo), '0000'))).rejects.toThrow(
      'failed (401)',
    );

    expect(session.current.user?.username).toBe('mia');
    expect(session.current.status).toBe('signedIn');
  });

  it('opens it at once with the PIN the phone checked, and spends that PIN meanwhile', async () => {
    const answer = holdBack(`POST ${ATTIC}/auth/token`);
    const session = await phone();

    await act(() => session.current.openKept(account(mia), '1234'));
    const openedAs = session.current.user;
    await act(async () => answer({ json: { token: 'fresh', user: mia } }));

    expect(openedAs?.username).toBe('mia');
    expect(sentTo(`POST ${ATTIC}/auth/token`)).toEqual([
      { accessToken: 'mia-access', pin: '1234' },
    ]);
    await waitFor(() => expect(session.current.client?.sessionToken).toBe('fresh'));
  });

  it('forgets a PIN the server turns down, and goes back to the profiles', async () => {
    const owner = { serverUrl: ATTIC, userId: 'mia' };
    await keepOfflinePin(owner, '1234');
    await savePinBehindBiometrics(ATTIC, 'mia', '1234');
    serve(`POST ${ATTIC}/auth/token`, { status: 401, json: { error: 'Wrong PIN' } });
    const session = await phoneOf(leo);
    act(() => session.current.adopt(ATTIC, signInOf(mia)));

    await act(() => session.current.openKept(account(mia), '1234'));

    await waitFor(() => expect(session.current.status).toBe('signedOut'));
    await waitFor(async () => expect(await knowsOfflinePin(owner)).toBe(false));
    expect([...keychain.entries.values()]).not.toContain('1234');
    expect(session.current.expired).toBeNull();
    expect(session.current.accounts.map(({ user }) => [user.username, user.hasPin])).toEqual([
      ['mia', true],
      ['leo', false],
    ]);
  });

  it('locks a profile again on its server', async () => {
    serve(`POST ${ATTIC}/auth/relock`, { status: 204 });
    const session = await phone();

    await act(() => session.current.relockAccount(account(leo)));

    expect(sentTo(`POST ${ATTIC}/auth/relock`)).toEqual([{ accessToken: 'leo-access' }]);
  });

  it('spends no credential before every lock sent for it has answered', async () => {
    const answer = holdBack(`POST ${ATTIC}/auth/relock`);
    serve(`POST ${ATTIC}/auth/token`, { json: { token: 'fresh', user: mia } });
    const session = await phoneOf(mia);
    act(() => session.current.switchProfile());
    serve(`POST ${ATTIC}/auth/relock`, { status: 204 });

    await act(() => session.current.relockAccount(account(mia)));
    await act(() => session.current.openKept(account(mia)));
    const spentEarly = sentTo(`POST ${ATTIC}/auth/token`);
    await act(async () => answer({ status: 204 }));

    await waitFor(() => expect(session.current.client?.sessionToken).toBe('fresh'));
    expect(spentEarly).toEqual([]);
    expect(sentTo(`POST ${ATTIC}/auth/token`)).toHaveLength(1);
  });
});

describe('a bearer the server no longer takes', () => {
  it('is renewed in silence, along with what the server knows of the person', async () => {
    const renamed = person('mia', { username: 'Mia the second' });
    serve(`POST ${ATTIC}/auth/token`, { json: { token: 'fresh', user: renamed } });
    const session = await phoneOf(mia);

    await act(async () => {
      await session.current.client?.refreshSession();
    });

    expect(session.current.status).toBe('signedIn');
    expect(session.current.user?.username).toBe('Mia the second');
    expect(session.current.client?.sessionToken).toBe('fresh');
  });

  it('sends the person back to the profiles once the server refuses their credential too', async () => {
    serve(`POST ${ATTIC}/auth/token`, { status: 401, json: { pinRequired: true } });
    const session = await phoneOf(mia);
    const { client } = session.current;

    await act(async () => {
      await client?.refreshSession();
    });

    expect(session.current).toMatchObject({ status: 'signedOut', user: null, client: null });
    expect(client?.hasAuth).toBe(false);
    expect(names(session.current.accounts)).toEqual(['mia']);
    expect(await loadActive()).toBeNull();
  });

  it('never puts the name of the one before on the profile that opened meanwhile', async () => {
    const answer = holdBack(`POST ${ATTIC}/auth/token`);
    const session = await phoneOf(mia);
    const renewal = session.current.client?.refreshSession();
    act(() => session.current.adopt(ATTIC, signInOf(leo)));

    await act(async () => {
      answer({ json: { token: 'fresh', user: mia } });
      await renewal;
    });

    expect(session.current.user?.username).toBe('leo');
  });

  it('names nobody once the one it was renewed for signed out', async () => {
    const answer = holdBack(`POST ${ATTIC}/auth/token`);
    const session = await phoneOf(mia);
    const renewal = session.current.client?.refreshSession();
    act(() => session.current.signOut());

    await act(async () => {
      answer({ json: { token: 'fresh', user: mia } });
      await renewal;
    });

    expect(session.current).toMatchObject({ status: 'signedOut', user: null });
  });

  it('leaves in the profile that opened while its refusal was on the way', async () => {
    const answer = holdBack(`POST ${ATTIC}/auth/token`);
    const session = await phoneOf(mia);
    const renewal = session.current.client?.refreshSession();
    act(() => session.current.adopt(ATTIC, signInOf(leo)));

    await act(async () => {
      answer({ status: 401 });
      await renewal;
    });

    expect(session.current).toMatchObject({ status: 'signedIn', user: { username: 'leo' } });
    expect(await loadActive()).toEqual({ serverUrl: ATTIC, userId: 'leo' });
  });
});

describe('going back to the profiles', () => {
  it('locks the profile again and keeps it on the phone', async () => {
    serve(`POST ${ATTIC}/auth/relock`, { status: 204 });
    const session = await phoneOf(mia);
    const { client } = session.current;

    act(() => session.current.switchProfile());

    expect(session.current).toMatchObject({
      status: 'signedOut',
      user: null,
      client: null,
      serverUrl: ATTIC,
    });
    expect(client?.hasAuth).toBe(false);
    expect(names(session.current.accounts)).toEqual(['mia']);
    expect(sentTo(`POST ${ATTIC}/auth/relock`)).toEqual([{ accessToken: 'mia-access' }]);
    await waitFor(async () => expect(await loadActive()).toBeNull());
  });

  it('drops the lock the phone kept on the profile', async () => {
    await setBiometricLockEnabled(ATTIC, 'mia', true);
    const session = await phoneOf(mia);

    act(() => session.current.signOut());

    await waitFor(async () => expect(await isBiometricLockEnabled(ATTIC, 'mia')).toBe(false));
  });

  it('works with the server out of reach', async () => {
    const session = await phoneOf(mia);

    act(() => session.current.switchProfile());

    await waitFor(() => expect(sentTo(`POST ${ATTIC}/auth/relock`)).toHaveLength(1));
    expect(session.current.status).toBe('signedOut');
  });

  it('asks nothing of a server when nobody was signed in', async () => {
    const session = await phone();

    act(() => session.current.switchProfile());
    act(() => session.current.signOut());

    expect(session.current.status).toBe('signedOut');
    expect(asked).toEqual([]);
  });
});

describe('signing out', () => {
  it('takes the profile off the phone and revokes its credential', async () => {
    serve(`POST ${ATTIC}/auth/logout`, { status: 204 });
    const session = await phoneOf(leo);
    act(() => session.current.adopt(ATTIC, signInOf(mia)));

    act(() => session.current.signOut());

    expect(session.current).toMatchObject({ status: 'signedOut', user: null, client: null });
    expect(names(session.current.accounts)).toEqual(['leo']);
    expect(sentTo(`POST ${ATTIC}/auth/logout`)).toEqual([{ accessToken: 'mia-access' }]);
    await waitFor(async () => expect(await loadActive()).toBeNull());
    expect(names(await loadAccounts())).toEqual(['leo']);
  });

  it('forgets the PIN the phone kept for the profile', async () => {
    const owner = { serverUrl: ATTIC, userId: 'mia' };
    await keepOfflinePin(owner, '1234');
    await savePinBehindBiometrics(ATTIC, 'mia', '1234');
    const session = await phoneOf(mia);

    act(() => session.current.signOut());

    await waitFor(async () => expect(await knowsOfflinePin(owner)).toBe(false));
    expect([...keychain.entries.values()]).not.toContain('1234');
  });

  it('works with the server out of reach', async () => {
    const session = await phoneOf(mia);

    act(() => session.current.signOut());

    await waitFor(() => expect(sentTo(`POST ${ATTIC}/auth/logout`)).toHaveLength(1));
    expect(session.current).toMatchObject({ status: 'signedOut', accounts: [] });
  });

  it('stays signed out when a page asked for before answers after', async () => {
    const answer = holdBack(`GET ${ATTIC}/auth/me`);
    const session = await phoneOf(mia);
    const page = session.current.client?.accounts.me();
    act(() => session.current.signOut());

    await act(async () => {
      answer({ json: { user: mia } });
      await page;
    });

    expect(session.current).toMatchObject({ status: 'signedOut', user: null, client: null });
  });

  it('stays signed out when the credential turns out to be refused after', async () => {
    const answer = holdBack(`POST ${ATTIC}/auth/token`);
    const session = await phoneOf(mia);
    const renewal = session.current.client?.refreshSession();
    act(() => session.current.signOut());

    await act(async () => {
      answer({ status: 401 });
      await renewal;
    });

    expect(session.current).toMatchObject({ status: 'signedOut', user: null, client: null });
  });
});

describe('taking something off the phone', () => {
  it('forgets a profile and the PIN kept for it', async () => {
    const owner = { serverUrl: ATTIC, userId: 'mia' };
    await keepOfflinePin(owner, '1234');
    await saveAccounts([account(mia), account(leo)]);
    const session = await phone();

    act(() => session.current.forgetAccount(account(mia)));

    expect(names(session.current.accounts)).toEqual(['leo']);
    await waitFor(async () => expect(await knowsOfflinePin(owner)).toBe(false));
  });

  it('takes a profile off the picker, signed out of the phone and of no other', async () => {
    const owner = { serverUrl: ATTIC, userId: 'mia' };
    await keepOfflinePin(owner, '1234');
    await saveAccounts([account(mia), account(mia, CABIN), account(leo)]);
    const session = await phone();

    act(() => session.current.removeProfile(owner));

    expect(session.current.accounts).toMatchObject([
      { serverUrl: CABIN, user: { id: 'mia' } },
      { serverUrl: ATTIC, user: { id: 'leo' } },
    ]);
    expect(session.current.removed).toEqual([owner]);
    expect(sentTo(`POST ${ATTIC}/auth/logout`)).toEqual([{ accessToken: 'mia-access' }]);
    expect(sentTo(`POST ${CABIN}/auth/logout`)).toEqual([]);
    await waitFor(async () => expect(await knowsOfflinePin(owner)).toBe(false));
  });

  it('takes off a profile that never signed in here, and signs nobody out', async () => {
    await saveAccounts([account(mia)]);
    const session = await phone();

    act(() => session.current.removeProfile({ serverUrl: ATTIC, userId: 'kid' }));

    expect(names(session.current.accounts)).toEqual(['mia']);
    expect(sentTo(`POST ${ATTIC}/auth/logout`)).toEqual([]);
  });

  it('still knows what was taken off when the app starts again', async () => {
    const kid = { serverUrl: ATTIC, userId: 'kid' };
    const before = await phone();
    act(() => before.current.removeProfile(kid));

    const session = await phone();

    expect(session.current.removed).toEqual([kid]);
  });

  it('puts back what was taken off a server, and nothing of another', async () => {
    const session = await phone();
    act(() => session.current.removeProfile({ serverUrl: ATTIC, userId: 'kid' }));
    act(() => session.current.removeProfile({ serverUrl: CABIN, userId: 'kid' }));

    act(() => session.current.restoreProfiles(ATTIC));

    expect(session.current.removed).toEqual([{ serverUrl: CABIN, userId: 'kid' }]);
  });

  it('puts back what was taken off a server when the phone connects to it', async () => {
    serve(`GET ${ATTIC}/health`, { json: HEALTH });
    const session = await phone();
    act(() => session.current.removeProfile({ serverUrl: ATTIC, userId: 'kid' }));

    await act(() => session.current.connect(ATTIC));

    expect(session.current.removed).toEqual([]);
  });

  it('forgets a server, signing out every profile kept for it and no other', async () => {
    const owner = { serverUrl: ATTIC, userId: 'mia' };
    await keepOfflinePin(owner, '1234');
    await saveAccounts([account(mia), account(leo), account(leo, CABIN)]);
    await saveServers([known(ATTIC), known(CABIN)]);
    const session = await phone();

    act(() => session.current.forgetServer(ATTIC));

    expect(session.current.accounts.map((kept) => kept.serverUrl)).toEqual([CABIN]);
    expect(session.current.servers).toEqual([known(CABIN)]);
    expect(sentTo(`POST ${ATTIC}/auth/logout`)).toEqual([
      { accessToken: 'mia-access' },
      { accessToken: 'leo-access' },
    ]);
    expect(sentTo(`POST ${CABIN}/auth/logout`)).toEqual([]);
    await waitFor(async () => expect(await loadServers()).toEqual([known(CABIN)]));
    await waitFor(async () => expect(await knowsOfflinePin(owner)).toBe(false));
  });

  it('moves to the next server when the one in use is forgotten', async () => {
    await saveServers([known(ATTIC), known(CABIN)]);
    const session = await phoneOf(mia);

    act(() => session.current.forgetServer(ATTIC));

    expect(session.current).toMatchObject({ status: 'signedOut', user: null, serverUrl: CABIN });
  });

  it('is on no server once the last one is forgotten', async () => {
    const session = await phoneOf(mia);

    act(() => session.current.forgetServer(ATTIC));

    expect(session.current).toMatchObject({ status: 'signedOut', serverUrl: null, servers: [] });
  });

  it('stays signed in when another server is forgotten', async () => {
    await saveServers([known(CABIN)]);
    const session = await phoneOf(mia);

    act(() => session.current.forgetServer(CABIN));

    expect(session.current).toMatchObject({ status: 'signedIn', serverUrl: ATTIC });
  });
});

describe('a person who changed their profile', () => {
  it('is shown as they are now, and remembered so', async () => {
    const session = await phoneOf(leo);
    act(() => session.current.adopt(ATTIC, signInOf(mia)));

    act(() => session.current.setUser(person('mia', { username: 'Mia the second' })));

    expect(session.current.user?.username).toBe('Mia the second');
    expect(names(session.current.accounts)).toEqual(['Mia the second', 'leo']);
    await waitFor(async () =>
      expect(names(await loadAccounts())).toEqual(['Mia the second', 'leo']),
    );
  });

  it('stays in the Kids experience when the server that answers does not say', async () => {
    const session = await phoneOf(person('leo', { kids: true, language: 'fr' }));

    act(() => session.current.setUser(person('leo', { language: 'de' })));

    expect(session.current.user).toMatchObject({ kids: true, language: 'de' });
    await waitFor(async () => expect((await loadAccounts())[0]?.user.kids).toBe(true));
  });

  it('leaves the Kids experience when the server says so', async () => {
    const session = await phoneOf(person('leo', { kids: true }));

    act(() => session.current.setUser(person('leo', { kids: false })));

    expect(session.current.user?.kids).toBe(false);
  });

  it('is remembered so, and not shown in the place of who is in now', async () => {
    const session = await phoneOf(mia);
    act(() => session.current.adopt(ATTIC, signInOf(leo)));

    act(() => session.current.setUser(person('mia', { username: 'Mia the second' })));

    expect(session.current.user?.username).toBe('leo');
    expect(names(session.current.accounts)).toEqual(['leo', 'Mia the second']);
  });

  it('is not shown any more once they signed out', async () => {
    const session = await phoneOf(mia);
    act(() => session.current.signOut());

    act(() => session.current.setUser(person('mia', { username: 'Mia the second' })));

    expect(session.current).toMatchObject({ user: null, accounts: [] });
  });
});
