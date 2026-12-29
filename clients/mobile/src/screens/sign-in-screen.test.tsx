import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { KromaApiError } from '@kromatv/client';
import {
  type AuthResult,
  type PublicUser,
  type SignInMethod,
  type SignInMethods,
  UserId,
} from '@kromatv/client/accounts';
import { FlowStarted } from '@kromatv/client/sso';
import { fakeClient, type PartialClient } from '@kromatv/client/test';
import { type DiscoveredServer, dropKidsProfileAsk, kidsProfileAsked } from '@kromatv/core';
import { KitProvider, PRESS_GUARD_MS } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetKeychain } from '#mobile/lib/keychain.fixture';
import type { AuthSession } from '#mobile/lib/session';
import type { MobileAccount, ServerEntry } from '#mobile/lib/storage';

const ATTIC = 'https://attic.example';
const CABIN = 'https://cabin.example';
const GARAGE = 'http://192.168.1.9:4040';
const APP = '/(app)/(tabs)';

interface Phone {
  session: unknown;
  clientOf: (url: string) => unknown;
  onLan: DiscoveredServer[];
}

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), params: {} }));
const browser = vi.hoisted(() => ({ openAuthSessionAsync: vi.fn() }));
const phone = vi.hoisted((): Phone => ({ session: null, clientOf: () => null, onLan: [] }));

vi.mock('expo-router', () => ({
  useRouter: () => router,
  useLocalSearchParams: () => router.params,
}));
vi.mock(
  'expo-secure-store',
  async () => (await import('#mobile/lib/keychain.fixture')).secureStore,
);
vi.mock('expo-haptics', () => ({}));
vi.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  default: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///docs/' }));
vi.mock('expo-localization', () => ({ getLocales: () => [] }));
vi.mock('expo-web-browser', () => browser);
vi.mock('@kromatv/core', async (original) => ({
  ...(await original<typeof import('@kromatv/core')>()),
  discoverServers: () => Promise.resolve(phone.onLan),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/local-ip', () => ({ getDeviceLocalIp: () => Promise.resolve(null) }));
vi.mock('#mobile/lib/device', () => ({ makeClient: (url: string) => phone.clientOf(url) }));
vi.mock('#mobile/lib/downloads/downloads', () => ({ useDownloads: () => ({ everyone: [] }) }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));
vi.mock('#mobile/components/gate-settings.component', () => ({ GateSettings: () => null }));
vi.mock('#mobile/components/ui', () => import('#mobile/components/ui/states.component'));

const { default: SignIn } = await import('../app/sign-in');

interface FakeServer {
  name?: string;
  down?: boolean;
  profiles?: PublicUser[];
  login?: (who: string, password: string) => Promise<AuthResult>;
  signIn?: SignInMethods;
  openKids?: () => Promise<AuthResult>;
  sso?: PartialClient['sso'];
}

const person = (id: string, username: string): PublicUser => ({
  id: UserId.parse(id),
  username,
  hasPin: false,
});

const account = (serverUrl: string, user: PublicUser, permissions: string[] = []) => ({
  serverUrl,
  accessToken: `token-${user.id}`,
  user: { ...user, email: `${user.username}@kroma.tv`, permissions },
});

const ANA = person('u1', 'Ana');
const LEO = person('u2', 'Léo');
const MIA = { id: UserId.parse('kid'), username: 'Mia' };
const SIGNED_IN: AuthResult = {
  token: 'session',
  accessToken: 'access',
  user: { ...LEO, email: 'leo@kroma.tv', permissions: [], createdAt: '2026-01-01T00:00:00Z' },
};
const HOME: SignInMethod = { id: 'p0', kind: 'oidc', label: 'Home', icon: 'home' };
const HEALTH = {
  status: 'ok',
  version: '1.0.0',
  ffprobe: true,
  libraries: 0,
  items: 0,
  shows: 0,
};
const STARTED = FlowStarted.parse({
  flowId: 'f1',
  secret: 's',
  authorizeUrl: 'https://id.test/a',
  expiresInSec: 600,
});
const down = () => Promise.reject(new TypeError('Network request failed'));

function clientFor({ name, down: silent = false, profiles = [], ...server }: FakeServer) {
  const { login = down, signIn, openKids, sso = { start: down } } = server;
  return fakeClient({
    accounts: {
      config: () => Promise.resolve({ publicUserList: true, hasAccounts: true, signIn }),
      users: () => Promise.resolve(profiles),
      kids: { list: () => Promise.resolve(openKids ? [MIA] : []), open: openKids },
      login,
    },
    sso,
    media: {
      health: () => (silent ? down() : Promise.resolve({ ...HEALTH, name })),
      splash: () => Promise.resolve([]),
      artwork: { resolve: () => null },
    },
  });
}

interface World {
  accounts?: MobileAccount[];
  servers?: ServerEntry[];
  serverUrl?: string | null;
  online?: Record<string, FakeServer>;
  session?: Partial<AuthSession>;
}

function world({ accounts = [], servers = [], serverUrl = ATTIC, online = {}, session }: World) {
  const clients = new Map<string, unknown>();
  phone.clientOf = (url) => {
    const client = clients.get(url) ?? clientFor(online[url] ?? {});
    clients.set(url, client);
    return client;
  };
  const held = {
    accounts,
    removed: [],
    expired: null,
    servers,
    serverUrl,
    requestLocale: () => 'en',
    renameServer: vi.fn(),
    relockAccount: vi.fn(() => Promise.resolve()),
    switchAccount: vi.fn(() => Promise.resolve()),
    openKept: vi.fn(() => Promise.resolve()),
    selectServer: vi.fn(),
    forgetAccount: vi.fn(),
    forgetServer: vi.fn(),
    removeProfile: vi.fn(),
    restoreProfiles: vi.fn(),
    connect: vi.fn(() => Promise.resolve()),
    adopt: vi.fn(),
    ...session,
  };
  phone.session = held;
  return held;
}

const PLATFORM = testPlatform();

const screenOf = () => (
  <KitProvider config={{ entry: { physicalKeyboard: true } }}>
    <AppPlatformContext value={PLATFORM}>{onScreen(<SignIn />)}</AppPlatformContext>
  </KitProvider>
);

const open = () => render(screenOf());
const press = (label: string) => fireEvent.click(screen.getByText(label));
const back = () => screen.queryByRole('button', { name: 'common.back' });
const fill = (field: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(field), { target: { value } });

function goBack() {
  const button = back();
  if (button) {
    fireEvent.click(button);
  }
}

function typePin(pin: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: pin } });
}

const entered = () => waitFor(() => expect(router.replace).toHaveBeenCalledWith(APP));

beforeEach(() => {
  resetKeychain();
  dropKidsProfileAsk();
  router.params = {};
  phone.onLan = [];
});

describe('the gate', () => {
  it('opens a remembered profile when its tile is tapped', async () => {
    const ana = account(ATTIC, ANA);
    const session = world({ accounts: [ana] });
    open();

    press('Ana');

    await entered();
    expect(session.openKept).toHaveBeenCalledWith(ana, undefined);
  });

  it('is the first step, with nowhere to go back to', () => {
    world({ accounts: [account(ATTIC, ANA)], serverUrl: null });

    open();

    expect(screen.getByText('auth.whoWatching')).toBeTruthy();
    expect(back()).toBeNull();
  });

  it('wears a padlock on a profile with a PIN alone', () => {
    world({ accounts: [account(ATTIC, { ...ANA, hasPin: true }), account(ATTIC, LEO)] });

    const { container } = open();

    expect(container.querySelectorAll('.tabler-icon-lock')).toHaveLength(1);
  });

  it('is the first step on a phone that is on a server', () => {
    world({ accounts: [account(ATTIC, ANA)] });

    open();

    expect(screen.getByText('auth.whoWatching')).toBeTruthy();
    expect(back()).toBeNull();
  });

  it('names the server under a profile only when there are several', async () => {
    const online = { [ATTIC]: { name: 'Attic' }, [CABIN]: { name: 'Cabin' } };
    world({ accounts: [account(ATTIC, ANA), account(CABIN, LEO)], online });

    open();

    expect(await screen.findByText('Attic')).toBeTruthy();
    expect(await screen.findByText('Cabin')).toBeTruthy();
  });

  it('names no server when every profile is on the same one', async () => {
    const session = world({
      accounts: [account(ATTIC, ANA)],
      online: { [ATTIC]: { name: 'Attic' } },
    });

    open();

    await waitFor(() => expect(session.renameServer).toHaveBeenCalledWith(ATTIC, 'Attic'));
    expect(screen.queryByText('Attic')).toBeNull();
  });

  it('says a server is out of reach and opens its profile on what the phone kept', async () => {
    const ana = account(ATTIC, ANA);
    const session = world({ accounts: [ana], online: { [ATTIC]: { down: true } } });
    open();
    await screen.findByText('profiles.serverOffline');

    press('Ana');

    await entered();
    expect(session.openKept).toHaveBeenCalledWith(ana, undefined);
  });

  it('reads a profile as a button, with what is wrong with its server', async () => {
    world({ accounts: [account(ATTIC, ANA)], online: { [ATTIC]: { down: true } } });

    open();

    expect(
      await screen.findByRole('button', { name: /Ana.*profiles\.serverOffline/ }),
    ).toBeTruthy();
  });

  it('asks the password of a profile the phone does not remember', async () => {
    const online = { [ATTIC]: { profiles: [ANA, LEO], login: () => Promise.resolve(SIGNED_IN) } };
    const session = world({ accounts: [account(ATTIC, ANA)], online });
    open();
    fireEvent.click(await screen.findByText('Léo'));

    fill('auth.password', 'secret');
    press('auth.login');

    await entered();
    expect(session.adopt).toHaveBeenCalledWith(ATTIC, SIGNED_IN);
    expect(screen.getAllByText('Léo')).toHaveLength(1);
  });

  it('keeps the profile whose password it asks once its server is forgotten', async () => {
    const leo = { ...LEO, avatarUrl: '/api/avatars/leo.webp' };
    world({ accounts: [account(ATTIC, ANA)], online: { [ATTIC]: { profiles: [leo] } } });
    const { rerender } = open();
    fireEvent.click(await screen.findByText('Léo'));

    world({ serverUrl: null });
    rerender(screenOf());

    expect(screen.getByText('Léo')).toBeTruthy();
    expect(screen.getByPlaceholderText('auth.password')).toBeTruthy();
  });

  it('offers no invitation to a person it knows already', async () => {
    world({ accounts: [account(ATTIC, ANA)], online: { [ATTIC]: { profiles: [ANA, LEO] } } });
    open();

    fireEvent.click(await screen.findByText('Léo'));

    expect(screen.getByPlaceholderText('auth.password')).toBeTruthy();
    expect(screen.queryByText('auth.haveInvite')).toBeNull();
  });

  it('takes a held profile off the phone once it is confirmed, and does not open it', () => {
    const session = world({ accounts: [account(ATTIC, ANA)] });
    open();

    fireEvent.contextMenu(screen.getByRole('button', { name: /Ana/ }));
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + PRESS_GUARD_MS);
    fireEvent.click(screen.getByText('common.remove'));
    now.mockReturnValue(Date.now() + PRESS_GUARD_MS);
    fireEvent.click(screen.getByRole('button', { name: 'common.remove' }));

    expect(session.removeProfile).toHaveBeenCalledExactlyOnceWith({
      serverUrl: ATTIC,
      userId: 'u1',
    });
    expect(session.openKept).not.toHaveBeenCalled();
  });

  it('shows no Kids profile taken off the phone', async () => {
    const online = { [ATTIC]: { openKids: vi.fn(), profiles: [LEO] } };
    const removed = [{ serverUrl: ATTIC, userId: MIA.id }];
    world({ accounts: [account(ATTIC, ANA)], online, session: { removed } });

    open();

    expect(await screen.findByText('Léo')).toBeTruthy();
    expect(screen.queryByText('Mia')).toBeNull();
  });

  it('enters the admin to add a Kids profile', async () => {
    const admin = account(ATTIC, ANA, ['users.manage']);
    const session = world({ accounts: [account(ATTIC, LEO), admin] });
    open();

    press('admin.addKids');

    await entered();
    expect(session.openKept).toHaveBeenCalledWith(admin, undefined);
    expect(kidsProfileAsked(ANA.id)).toBe(true);
  });

  it('opens a Kids profile a member here may open', async () => {
    const openKids = () => Promise.resolve(SIGNED_IN);
    const session = world({ accounts: [account(ATTIC, ANA)], online: { [ATTIC]: { openKids } } });
    open();

    fireEvent.click(await screen.findByText('Mia'));

    await entered();
    expect(session.adopt).toHaveBeenCalledWith(ATTIC, SIGNED_IN);
  });

  it('says when a Kids profile could not be opened', async () => {
    world({ accounts: [account(ATTIC, ANA)], online: { [ATTIC]: { openKids: down } } });
    open();

    fireEvent.click(await screen.findByText('Mia'));

    expect(await screen.findByText('auth.loginFailed')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('offers no Kids profile without an admin among the profiles', () => {
    world({ accounts: [account(ATTIC, ANA)] });

    open();

    expect(screen.queryByText('admin.addKids')).toBeNull();
  });
});

const askingFor = (pin: string) => ({
  switchAccount: vi.fn((_account: MobileAccount, typed?: string) =>
    typed === pin ? Promise.resolve() : Promise.reject(new KromaApiError(401, 'pin')),
  ),
});

describe('a profile with a PIN', () => {
  const locked = account(ATTIC, { ...ANA, hasPin: true });

  it('opens once its four digits are typed', async () => {
    const session = world({ accounts: [locked], session: askingFor('1234') });
    open();
    press('Ana');
    await screen.findByText('auth.pinRequired');

    typePin('1234');

    await entered();
    expect(session.switchAccount).toHaveBeenCalledExactlyOnceWith(locked, '1234');
  });

  it('asks for it once the server says the profile got one', async () => {
    const online = { [ATTIC]: { profiles: [{ ...ANA, hasPin: true }, LEO] } };
    const session = world({ accounts: [account(ATTIC, ANA)], online });
    open();
    await screen.findByText('Léo');

    press('Ana');

    expect(await screen.findByText('auth.pinRequired')).toBeTruthy();
    expect(session.openKept).not.toHaveBeenCalled();
  });

  it('waits for the fourth digit', async () => {
    const session = world({ accounts: [locked], session: askingFor('1234') });
    open();
    press('Ana');
    await screen.findByText('auth.pinRequired');

    typePin('123');

    expect(session.switchAccount).not.toHaveBeenCalled();
  });

  it('stays on the pad when the PIN is wrong, and leaves it clean', async () => {
    world({ accounts: [locked], session: askingFor('1234') });
    open();
    press('Ana');
    await screen.findByText('auth.pinRequired');

    typePin('9999');
    await screen.findByText('auth.pinIncorrect');
    goBack();

    expect(screen.getByText('auth.whoWatching')).toBeTruthy();
    expect(screen.queryByText('auth.pinIncorrect')).toBeNull();
  });
});

describe('a profile whose session its server ended', () => {
  const expired = { ...SIGNED_IN.user, avatarUrl: '/api/avatars/leo.webp' };

  it('is asked its password, and told why', () => {
    world({ accounts: [account(ATTIC, ANA)], session: { expired } });

    open();

    expect(screen.getByText('Léo')).toBeTruthy();
    expect(screen.getByPlaceholderText('auth.password')).toBeTruthy();
    expect(screen.getByText('auth.sessionExpiredHint')).toBeTruthy();
  });

  it('can be left for the other profiles', () => {
    world({ accounts: [account(ATTIC, ANA)], session: { expired } });
    open();

    goBack();

    expect(screen.getByText('auth.whoWatching')).toBeTruthy();
    expect(screen.queryByText('auth.sessionExpiredHint')).toBeNull();
  });
});

describe('the servers', () => {
  const servers = [{ url: ATTIC, name: 'Attic', lastUsedAt: 1 }];

  it('opens the form of the saved server picked', () => {
    const session = world({ servers });
    open();
    press('profiles.add');

    press('Attic');

    expect(session.selectServer).toHaveBeenCalledWith(ATTIC);
    expect(screen.getByPlaceholderText('auth.emailOrUsername')).toBeTruthy();
  });

  it('goes back one step at a time, from the form to the servers to the gate', () => {
    world({ servers });
    open();
    press('profiles.add');
    press('Attic');

    goBack();
    expect(screen.getByText('connect.localServers')).toBeTruthy();
    goBack();

    expect(screen.getByText('auth.whoWatching')).toBeTruthy();
  });

  it('lists a server found nearby once, and connects to it', async () => {
    phone.onLan = [{ url: ATTIC, name: 'Attic' }, { url: GARAGE }];
    const session = world({ servers });
    open();
    press('profiles.add');

    fireEvent.click(await screen.findByText('192.168.1.9:4040'));

    expect(await screen.findByPlaceholderText('auth.emailOrUsername')).toBeTruthy();
    expect(session.connect).toHaveBeenCalledWith(GARAGE);
  });

  it('says when the server found nearby does not answer', async () => {
    phone.onLan = [
      { url: ATTIC, name: 'Attic' },
      { url: GARAGE, name: 'Garage' },
    ];
    world({ servers, session: { connect: down } });
    open();
    press('profiles.add');

    fireEvent.click(await screen.findByText('Garage'));

    expect(await screen.findByText('connect.serverNotFound')).toBeTruthy();
    expect(screen.getAllByText('Attic')).toHaveLength(1);
  });

  it('marks a saved server out of reach', async () => {
    world({ servers, online: { [ATTIC]: { down: true } } });
    open();

    press('profiles.add');

    expect(await screen.findByText('profiles.serverOffline · attic.example')).toBeTruthy();
  });

  it('asks a saved server out of reach again when it is picked', async () => {
    const session = world({ servers, online: { [ATTIC]: { down: true } } });
    open();
    press('profiles.add');
    await screen.findByText('profiles.serverOffline · attic.example');

    press('Attic');

    expect(await screen.findByPlaceholderText('auth.emailOrUsername')).toBeTruthy();
    expect(session.connect).toHaveBeenCalledWith(ATTIC);
  });

  it('takes a saved server off the phone once it is confirmed', () => {
    const session = world({ servers });
    open();
    press('profiles.add');
    press('common.edit');
    press('Attic');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + PRESS_GUARD_MS);

    fireEvent.click(screen.getByRole('button', { name: 'common.remove' }));

    expect(session.forgetServer).toHaveBeenCalledExactlyOnceWith(ATTIC);
  });

  it('are the first step of a new phone, with nowhere to go back to', () => {
    router.params = { phase: 'server' };
    world({ serverUrl: null });

    open();

    expect(screen.getByText('connect.localServers')).toBeTruthy();
    expect(back()).toBeNull();
  });

  it('opens an invitation from the list of servers', () => {
    world({ servers });
    open();
    press('profiles.add');

    press('auth.haveInvite');

    expect(router.push).toHaveBeenCalledExactlyOnceWith('/join');
  });

  it('opens an invitation from the form of a server', () => {
    world({ servers });
    open();
    press('profiles.add');
    press('Attic');

    press('auth.haveInvite');

    expect(router.push).toHaveBeenCalledExactlyOnceWith('/join');
  });

  it('opens the address screen for a server that is not listed', () => {
    world({ servers });
    open();
    press('profiles.add');

    press('connect.addServerTitle');

    expect(router.push).toHaveBeenCalledWith('/connect');
  });
});

function signingIn(login: FakeServer['login']) {
  router.params = { phase: 'form' };
  world({ online: { [ATTIC]: { name: 'Attic', login } } });
}

function submit(who: string, password: string) {
  fill('auth.emailOrUsername', who);
  fill('auth.password', password);
  fireEvent.keyDown(screen.getByPlaceholderText('auth.password'), { key: 'Enter' });
}

describe('the form', () => {
  it('is the first step after a server was just added, under its name', async () => {
    signingIn(down);

    open();

    expect(screen.getByPlaceholderText('auth.emailOrUsername')).toBeTruthy();
    expect(await screen.findByText('Attic')).toBeTruthy();
  });

  it('opens when a server is added while the gate is up', () => {
    world({});
    const { rerender } = open();

    router.params = { phase: 'form' };
    rerender(screenOf());
    router.params = {};
    rerender(screenOf());

    expect(screen.getByPlaceholderText('auth.emailOrUsername')).toBeTruthy();
  });

  it('names no server before one is chosen', () => {
    router.params = { phase: 'form' };
    world({ serverUrl: null });

    open();

    expect(screen.getByText('auth.signinTitle')).toBeTruthy();
    expect(screen.queryByText('KROMA')).toBeNull();
  });

  it('keeps the password behind a link on a server that signs in elsewhere', async () => {
    router.params = { phase: 'form' };
    world({ online: { [ATTIC]: { signIn: { methods: [HOME] } } } });
    open();

    fireEvent.click(await screen.findByText('auth.usePassword'));

    expect(screen.getByPlaceholderText('auth.password')).toBeTruthy();
  });

  it('says when a provider could not be reached', async () => {
    router.params = { phase: 'form' };
    world({ online: { [ATTIC]: { signIn: { methods: [HOME] } } } });
    open();

    fireEvent.click(await screen.findByText('Continue with Home'));

    expect(await screen.findByText('auth.providerFailed')).toBeTruthy();
  });

  it('opens the welcome of a person a provider brings in for the first time', async () => {
    const returned = { type: 'success', url: 'kroma://sso?flow=f1&code=c' };
    const newcomer = { ...SIGNED_IN, status: 'signedIn' as const, isNew: true };
    const sso = { start: async () => STARTED, finish: async () => newcomer };
    router.params = { phase: 'form' };
    world({ serverUrl: CABIN, online: { [CABIN]: { signIn: { methods: [HOME] }, sso } } });
    browser.openAuthSessionAsync.mockResolvedValue(returned);
    open();

    fireEvent.click(await screen.findByText('Continue with Home'));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(app)/welcome'));
    expect(router.replace).not.toHaveBeenCalledWith(APP);
  });

  it('signs in with a name typed with spaces around it', async () => {
    const login = vi.fn((_who: string, _password: string) => Promise.resolve(SIGNED_IN));
    signingIn(login);
    open();

    submit(' leo ', 'secret');

    await entered();
    expect(login).toHaveBeenCalledWith('leo', 'secret');
  });

  it('sends nothing without a name', () => {
    const login = vi.fn(() => Promise.resolve(SIGNED_IN));
    signingIn(login);
    open();

    submit('  ', 'secret');

    expect(login).not.toHaveBeenCalled();
  });

  it('says why the server refused', async () => {
    signingIn(() => Promise.reject(new KromaApiError(401, 'no', { error: 'Account disabled' })));
    open();

    submit('leo', 'wrong');

    expect(await screen.findByText('Account disabled')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('says the sign-in failed when the server never answered', async () => {
    signingIn(down);
    open();

    submit('leo', 'secret');

    expect(await screen.findByText('auth.loginFailed')).toBeTruthy();
  });
});
