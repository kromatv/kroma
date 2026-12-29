import {
  loadAccounts,
  loadSession,
  saveSession,
  type SessionResult,
  type StoredSession,
  UserId,
} from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { recordingClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { type ReactNode, useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth, useAuthMaybe } from './auth';

const HOME = 'http://home.test';
const CABIN = 'http://cabin.test';

interface Answer {
  ok?: boolean;
  status?: number;
  json?: unknown;
}

type Exchange = () => Answer;

function profile(name: string, serverUrl = HOME): StoredSession {
  return {
    serverUrl,
    accessToken: `${name}-access`,
    user: {
      id: UserId.parse(`u-${name}`),
      email: `${name}@kroma.tv`,
      username: name,
      permissions: ['playback'],
      createdAt: '2026-01-01T00:00:00Z',
      hasPin: false,
    },
  };
}

const refused = (status: number, body: object = {}): Exchange => {
  return () => ({ ok: false, status, json: { error: 'no', ...body } });
};

const offline: Exchange = () => {
  throw new TypeError('Failed to fetch');
};

const ALEX = profile('alex');
const LEA = profile('lea');
const minted = (of: StoredSession, token = 'session-1'): Exchange => {
  return () => ({ json: { token, user: of.user } });
};

function serverAt(baseUrl: string, exchange: Exchange) {
  const answers = { exchange };
  const { client, calls } = recordingClient(
    (url) => (url.endsWith('/auth/token') ? answers.exchange() : {}),
    { baseUrl },
  );
  return {
    client,
    answers,
    asked: (path: string) => calls.filter((call) => call.path === path),
  };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

function television(...servers: ReturnType<typeof serverAt>[]) {
  const signedIn = vi.fn();
  const shown: string[] = [];
  let setServer: (url: string) => void = signedIn;
  function Tv({ children }: Readonly<{ children: ReactNode }>) {
    const [active, setActive] = useState(servers[0]?.client.baseUrl ?? null);
    useEffect(() => {
      setServer = setActive;
    }, []);
    const client = servers.find((one) => one.client.baseUrl === active)?.client ?? null;
    return (
      <AuthProvider
        client={client}
        activeServerUrl={active}
        setActiveServer={setActive}
        onSignedInChange={signedIn}
      >
        {children}
      </AuthProvider>
    );
  }
  function useShown() {
    const auth = useAuth();
    useEffect(() => {
      shown.push(`${auth.user?.username ?? 'nobody'} ${auth.ready ? 'ready' : 'waiting'}`);
    });
    return auth;
  }
  const { result, unmount } = renderHook(() => useShown(), { wrapper: Tv });
  return {
    auth: result,
    unmount,
    signedIn,
    shown,
    moveTo: (url: string) => act(() => setServer(url)),
  };
}

async function signedInAs(who: StoredSession) {
  saveSession(who);
  const server = serverAt(HOME, minted(who));
  const tv = television(server);
  await settle();
  return { ...server, ...tv };
}

describe('the boot of a television', () => {
  it('is ready at once while nobody is signed in', () => {
    const { auth, signedIn } = television(serverAt(HOME, offline));

    expect(auth.current.ready).toBe(true);
    expect(auth.current.user).toBeNull();
    expect(signedIn).toHaveBeenLastCalledWith(false);
  });

  it('is ready with a session once its bearer is live', async () => {
    saveSession(ALEX);
    const { client } = serverAt(HOME, minted(ALEX));
    const { auth, signedIn } = television({ ...serverAt(HOME, minted(ALEX)), client });

    expect(auth.current.ready).toBe(false);
    expect(auth.current.user?.username).toBe('alex');
    expect(signedIn).toHaveBeenLastCalledWith(false);
    await settle();

    expect(auth.current.ready).toBe(true);
    expect(client.sessionToken).toBe('session-1');
    expect(signedIn).toHaveBeenLastCalledWith(true);
  });

  it('asks for a film with the ticket of the session it was given ahead', async () => {
    saveSession(ALEX);
    const { client, asked } = serverAt(HOME, offline);
    const ahead = {
      open: async () => ({ token: 'ahead', mediaTicket: 'seat-12', user: ALEX.user }),
    };

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
        <AuthProvider
          client={client}
          activeServerUrl={HOME}
          setActiveServer={vi.fn()}
          onSignedInChange={vi.fn()}
          sessionAhead={ahead}
        >
          {children}
        </AuthProvider>
      ),
    });
    await settle();

    expect(result.current.ready).toBe(true);
    expect(client.media.streamUrl(ItemId.parse('dune'))).toContain('t=seat-12');
    expect(asked('/auth/token')).toEqual([]);
  });

  it('keeps the profile it knows when the server says the same of it', async () => {
    saveSession(ALEX);
    const { auth } = television(serverAt(HOME, minted(ALEX)));
    const known = auth.current.user;

    await settle();

    expect(auth.current.user).toBe(known);
  });

  it('takes in what changed of the profile, a permission included', async () => {
    saveSession(ALEX);
    const user = { ...ALEX.user, permissions: ['downloads'] };
    const { auth } = television(serverAt(HOME, minted({ ...ALEX, user })));

    await settle();

    expect(auth.current.user?.permissions).toEqual(['downloads']);
    expect(loadSession()?.user.permissions).toEqual(['downloads']);
  });

  it('returns to the picker, profile kept, when the server cannot be reached', async () => {
    saveSession(ALEX);
    const { client, ...server } = serverAt(HOME, offline);
    const { auth } = television({ client, ...server });

    await settle();

    expect(auth.current.user).toBeNull();
    expect(auth.current.accounts.map((a) => a.user.username)).toEqual(['alex']);
    expect(loadSession()).toBeNull();
    expect(client.hasAuth).toBe(false);
  });

  it('forgets a profile whose token was revoked, and only on that server', async () => {
    saveSession(profile('alex', CABIN));
    saveSession(ALEX);

    const { auth } = television(serverAt(HOME, refused(401, { tokenInvalid: true })));
    await settle();

    expect(auth.current.user).toBeNull();
    expect(auth.current.accounts.map((a) => a.serverUrl)).toEqual([CABIN]);
  });

  it('shows the lock of a profile that was given a PIN elsewhere', async () => {
    saveSession(ALEX);

    const { auth } = television(serverAt(HOME, refused(401, { pinRequired: true })));
    await settle();

    expect(auth.current.user).toBeNull();
    expect(auth.current.accounts.map((a) => a.user.hasPin)).toEqual([true]);
    expect(loadSession()).toBeNull();
  });

  it('never sends the token of one server to another', async () => {
    saveSession(profile('alex', CABIN));
    const home = serverAt(HOME, minted(ALEX));

    const { auth } = television(home);
    await settle();

    expect(home.asked('/auth/token')).toHaveLength(0);
    expect(home.client.hasAuth).toBe(false);
    expect(auth.current.user).toBeNull();
    expect(auth.current.isUnlocked(profile('alex', CABIN))).toBe(false);
    expect(loadSession()).toBeNull();
    expect(auth.current.accounts).toHaveLength(1);
  });

  it('signs out before a screen sees the profile on the server it moved to', async () => {
    saveSession(ALEX);
    const home = serverAt(HOME, minted(ALEX));
    const cabin = serverAt(CABIN, minted(ALEX));
    const { auth, shown, moveTo } = television(home, cabin);
    await settle();
    shown.length = 0;

    moveTo(CABIN);
    await settle();

    expect(new Set(shown)).toEqual(new Set(['nobody ready']));
    expect(cabin.asked('/auth/token')).toHaveLength(0);
    expect(cabin.client.hasAuth).toBe(false);
    expect(auth.current.isUnlocked(ALEX)).toBe(false);
    expect(loadSession()).toBeNull();
    expect(auth.current.accounts).toHaveLength(1);
  });

  it('shows the profile it remembers while it has no server to ask', () => {
    saveSession(ALEX);

    const { auth } = television();

    expect(auth.current.ready).toBe(true);
    expect(auth.current.user?.username).toBe('alex');
  });

  it('leaves the session alone when an answer comes back after it was closed', async () => {
    saveSession(ALEX);
    const { client, ...server } = serverAt(HOME, minted(ALEX));
    const { unmount } = television({ client, ...server });

    unmount();
    await settle();

    expect(client.hasAuth).toBe(false);
  });

  it('leaves the session alone when a refusal comes back after it was closed', async () => {
    saveSession(ALEX);
    const { unmount } = television(serverAt(HOME, refused(401, { tokenInvalid: true })));

    unmount();
    await settle();

    expect(loadSession()?.user.username).toBe('alex');
  });
});

describe('a bearer renewed mid-session', () => {
  it('replaces the one in use and keeps the profile signed in', async () => {
    const { auth, client, answers } = await signedInAs(ALEX);
    answers.exchange = minted(ALEX, 'session-2');

    const token = await act(() => client.refreshSession());

    expect(token).toBe('session-2');
    expect(client.sessionToken).toBe('session-2');
    expect(auth.current.ready).toBe(true);
  });

  it.each([
    ['is restarting', refused(502)],
    ['is out of reach', offline],
  ])('stays open while the server %s, and is renewed at the next refusal', async (_, exchange) => {
    const { auth, client, answers } = await signedInAs(ALEX);
    answers.exchange = exchange;
    const missed = await act(() => client.refreshSession());
    const kept = auth.current.user?.username;
    answers.exchange = minted(ALEX, 'session-2');

    const token = await act(() => client.refreshSession());

    expect(missed).toBeUndefined();
    expect(kept).toBe('alex');
    expect(token).toBe('session-2');
  });

  it('never gives a profile the bearer the one before was waiting for', async () => {
    const { auth, client } = await signedInAs(ALEX);
    const answers: ((opened: SessionResult) => void)[] = [];
    const alex = new Promise<SessionResult>((resolve) => answers.push(resolve));
    vi.spyOn(client.accounts, 'exchangeToken').mockImplementation(async (accessToken) =>
      accessToken === ALEX.accessToken ? alex : { token: 'lea-session', user: LEA.user },
    );
    const renewed = client.refreshSession();

    act(() => auth.current.activate(LEA));
    answers[0]?.({ token: 'alex-session', user: ALEX.user });
    await act(() => renewed);
    await settle();

    expect(client.sessionToken).toBe('lea-session');
    expect(auth.current.user?.username).toBe('lea');
    expect(loadSession()).toMatchObject({ accessToken: 'lea-access', user: { username: 'lea' } });
  });

  it('returns to the picker when the server refuses to renew it', async () => {
    const { auth, client, answers } = await signedInAs(ALEX);
    answers.exchange = refused(401);

    const token = await act(() => client.refreshSession());

    expect(token).toBeUndefined();
    expect(client.hasAuth).toBe(false);
    expect(auth.current.user).toBeNull();
    expect(auth.current.isUnlocked(ALEX)).toBe(false);
    expect(auth.current.accounts).toHaveLength(1);
  });
});

describe('signing in on a television', () => {
  const paired = { token: 'paired', accessToken: 'lea-access', user: LEA.user };

  it('uses the bearer the server just handed over, without asking for another', async () => {
    const home = serverAt(HOME, offline);
    const { auth, signedIn } = television(home);

    act(() => auth.current.login({ ...paired, mediaTicket: 'ticket' }, `${HOME}/`));
    await settle();

    expect(home.asked('/auth/token')).toHaveLength(0);
    expect(home.client.sessionToken).toBe('paired');
    expect(home.client.session.sessionMediaTicket()).toBe('ticket');
    expect(auth.current.session).toMatchObject({ serverUrl: HOME, accessToken: 'lea-access' });
    expect(auth.current.accounts).toHaveLength(1);
    expect(auth.current.isUnlocked(LEA)).toBe(true);
    expect(signedIn).toHaveBeenLastCalledWith(true);
  });

  it('gets the bearer of another server from that server', async () => {
    const home = serverAt(HOME, offline);
    const cabin = serverAt(CABIN, minted(LEA, 'cabin-session'));
    const { auth } = television(home, cabin);

    act(() => auth.current.login(paired, CABIN));
    expect(auth.current.ready).toBe(false);
    await settle();

    expect(auth.current.ready).toBe(true);
    expect(home.client.hasAuth).toBe(false);
    expect(cabin.client.sessionToken).toBe('cabin-session');
    expect(loadSession()?.serverUrl).toBe(CABIN);
  });
});

describe('picking a remembered profile', () => {
  it('swaps the profile in use for it', async () => {
    const { auth, answers, client } = await signedInAs(ALEX);
    answers.exchange = minted(LEA, 'lea-session');

    act(() => auth.current.activate({ ...LEA, serverUrl: `${HOME}//` }));
    expect(auth.current.ready).toBe(false);
    await settle();

    expect(auth.current.session).toMatchObject({ serverUrl: HOME, user: { username: 'lea' } });
    expect(client.sessionToken).toBe('lea-session');
    expect(auth.current.accounts.map((a) => a.user.username)).toEqual(['lea', 'alex']);
    expect(auth.current.isUnlocked(LEA)).toBe(true);
  });
});

describe('going back to the picker', () => {
  it('locks the profile again and keeps it on the list', async () => {
    const { auth, asked, client } = await signedInAs(ALEX);

    act(() => auth.current.switchProfile());
    await settle();

    expect(asked('/auth/relock').map((call) => call.body)).toEqual([
      { accessToken: 'alex-access' },
    ]);
    expect(auth.current.user).toBeNull();
    expect(auth.current.isUnlocked(ALEX)).toBe(false);
    expect(client.hasAuth).toBe(false);
    expect(loadSession()).toBeNull();
    expect(loadAccounts()).toHaveLength(1);
  });

  it('locks nothing while nobody is signed in', async () => {
    const home = serverAt(HOME, offline);
    const { auth } = television(home);

    act(() => auth.current.switchProfile());
    await settle();

    expect(home.asked('/auth/relock')).toHaveLength(0);
  });

  it('is possible with no server to tell', () => {
    saveSession(ALEX);
    const { auth } = television();

    act(() => auth.current.switchProfile());

    expect(auth.current.user).toBeNull();
    expect(loadSession()).toBeNull();
  });
});

describe('forgetting a profile', () => {
  it('signs out when it is the one in use', async () => {
    const { auth, client } = await signedInAs(ALEX);

    act(() => auth.current.forget(ALEX.user.id, `${HOME}/`));
    await settle();

    expect(auth.current.user).toBeNull();
    expect(auth.current.accounts).toEqual([]);
    expect(client.hasAuth).toBe(false);
    expect(loadSession()).toBeNull();
  });

  it('keeps the profile in use when another one goes', async () => {
    saveSession(LEA);
    const { auth, client } = await signedInAs(ALEX);

    act(() => auth.current.forget(LEA.user.id, HOME));

    expect(auth.current.user?.username).toBe('alex');
    expect(auth.current.accounts.map((a) => a.user.username)).toEqual(['alex']);
    expect(client.sessionToken).toBe('session-1');
  });

  it('keeps the profile in use when its twin on another server goes', async () => {
    saveSession(profile('alex', CABIN));
    const { auth } = await signedInAs(ALEX);

    act(() => auth.current.forget(ALEX.user.id, CABIN));

    expect(auth.current.user?.username).toBe('alex');
    expect(auth.current.accounts.map((a) => a.serverUrl)).toEqual([HOME]);
  });

  it('signs out with no server to tell', () => {
    saveSession(ALEX);
    const { auth } = television();

    act(() => auth.current.forget(ALEX.user.id, HOME));

    expect(auth.current.user).toBeNull();
  });
});

describe('signing out', () => {
  it('revokes the token and forgets the profile', async () => {
    const { auth, asked, client } = await signedInAs(ALEX);

    await act(() => auth.current.logout());

    expect(asked('/auth/logout').map((call) => call.body)).toEqual([
      { accessToken: 'alex-access' },
    ]);
    expect(auth.current.user).toBeNull();
    expect(auth.current.accounts).toEqual([]);
    expect(auth.current.isUnlocked(ALEX)).toBe(false);
    expect(client.hasAuth).toBe(false);
    expect(loadSession()).toBeNull();
  });

  it('signs out here even when the server cannot be told', async () => {
    const { auth, client } = await signedInAs(ALEX);
    vi.spyOn(client.accounts, 'logout').mockRejectedValue(new TypeError('Failed to fetch'));

    await act(() => auth.current.logout());

    expect(auth.current.user).toBeNull();
    expect(auth.current.accounts).toEqual([]);
  });

  it('keeps the list of profiles while nobody is signed in', async () => {
    saveSession(ALEX);
    localStorage.removeItem('kroma.session');
    const { auth } = television();

    await act(() => auth.current.logout());

    expect(auth.current.accounts).toHaveLength(1);
  });
});

describe('a change the viewer makes to their own profile', () => {
  it('reaches the session, the device and the picker', async () => {
    const { auth } = await signedInAs(ALEX);

    act(() => auth.current.updateUser({ hasPin: true }));

    expect(auth.current.user?.hasPin).toBe(true);
    expect(auth.current.accounts.map((a) => a.user.hasPin)).toEqual([true]);
    expect(loadSession()?.user.hasPin).toBe(true);
  });

  it('is dropped while nobody is signed in', () => {
    const { auth } = television();

    act(() => auth.current.updateUser({ hasPin: true }));

    expect(auth.current.user).toBeNull();
    expect(loadSession()).toBeNull();
  });
});

describe('a screen outside the provider', () => {
  it('is refused a session, or told there is none', () => {
    expect(() => renderHook(() => useAuth())).toThrow(/inside <AuthProvider>/);
    expect(renderHook(() => useAuthMaybe()).result.current).toBeNull();
  });
});
