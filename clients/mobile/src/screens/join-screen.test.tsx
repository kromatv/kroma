import { recordingClient, signedInUser } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { AuthSession } from '#mobile/lib/session';

type Answer = ReturnType<NonNullable<Parameters<typeof recordingClient>[0]>>;

interface FakeSession extends Pick<AuthSession, 'requestLocale' | 'serverUrl' | 'servers'> {
  adopt: Mock<AuthSession['adopt']>;
  selectServer: Mock<AuthSession['selectServer']>;
}

const HOME = 'https://home.test';
const LINK = `${HOME}/join?invite=i1`;
const WELCOME = '/(app)/welcome';

const phone = vi.hoisted((): { params: object; client: unknown; session: FakeSession } => ({
  params: {},
  client: null,
  session: {
    adopt: vi.fn(),
    selectServer: vi.fn(),
    requestLocale: () => 'en',
    serverUrl: null,
    servers: [],
  },
}));
const router = vi.hoisted(() => ({
  replace: vi.fn(),
  back: vi.fn(),
  canGoBack: vi.fn(() => true),
  startOver: vi.fn(),
}));
const browser = vi.hoisted(() => ({ openAuthSessionAsync: vi.fn() }));

vi.mock('expo-router', () => ({
  useRouter: () => router,
  useLocalSearchParams: () => phone.params,
}));
vi.mock('expo-web-browser', () => browser);
vi.mock('expo-secure-store', () => ({}));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///docs/' }));
vi.mock('expo-localization', () => ({ getLocales: () => [] }));
vi.mock('#mobile/lib/start-over.hook', () => ({ useStartOver: () => router.startOver }));
vi.mock('#mobile/lib/i18n', async () => ({ useT: (await import('@kromatv/ui')).useT }));
vi.mock('#mobile/lib/local-ip', () => ({ getDeviceLocalIp: () => Promise.resolve(null) }));
vi.mock('#mobile/lib/device', () => ({ makeClient: () => phone.client }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));
vi.mock('#mobile/components/gate-settings.component', () => ({ GateSettings: () => null }));
vi.mock('#mobile/components/ui', () => import('#mobile/components/ui/states.component'));

const { default: Join } = await import('../app/join');

const HEALTH = {
  status: 'ok',
  version: '1.0.0',
  ffprobe: true,
  libraries: 0,
  items: 0,
  shows: 0,
  name: 'Attic',
};
const CONFIG = { publicUserList: false, hasAccounts: true };
const GOOGLE = { id: 'p1', kind: 'oidc', label: 'Google' };
const SESSION = { token: 't', accessToken: 'a', user: signedInUser({ username: 'ana' }) };

const inputHost = createInputTestHost();

function answering(answers: Record<string, Answer> = {}) {
  const server: Record<string, Answer> = {
    '/health': { json: HEALTH },
    '/invites/i1': { json: { valid: true } },
    '/auth/config': { json: CONFIG },
    '/auth/register': { json: SESSION },
    ...answers,
  };
  const { client, calls } = recordingClient((url) => {
    const [, answer] = Object.entries(server).find(([end]) => url.endsWith(end)) ?? [];
    return answer ?? { json: {} };
  });
  phone.client = client;
  return calls;
}

const open = () =>
  act(async () =>
    inputHost.render(
      <I18nProvider locale="en">
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          <Join />
        </KitProvider>
      </I18nProvider>,
    ),
  );

const type = (field: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(field), { target: { value } });

const linkField = () => screen.getByLabelText<HTMLInputElement>('Invitation link');

const paste = (link: string) => fireEvent.change(linkField(), { target: { value: link } });

const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })));

function fill() {
  type('Email', ' ana@kroma.test ');
  type('Username', ' ana ');
  type('Password', 'a secret');
}

const enter = () => fireEvent.keyDown(screen.getByPlaceholderText('Password'), { key: 'Enter' });

const registrations = (calls: ReturnType<typeof answering>) =>
  calls.filter(({ url }) => url.endsWith('/auth/register'));

const field = (name: string) => screen.getByPlaceholderText<HTMLInputElement>(name).value;

beforeEach(() => {
  phone.params = {};
  phone.session.servers = [{ url: HOME, lastUsedAt: 0 }];
  router.canGoBack.mockReturnValue(true);
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('the invitation link', () => {
  it('opens the form of the server it names', async () => {
    answering();
    await open();
    paste(`Join us: ${LINK}`);

    await press('Continue');

    expect(await screen.findByText('Attic · home.test')).toBeTruthy();
    expect(screen.getByPlaceholderText('Email')).toBeTruthy();
  });

  it('is followed at once when it leads to a server the phone knows', async () => {
    answering();
    phone.params = { server: HOME, invite: 'i1' };

    await open();

    expect(await screen.findByPlaceholderText('Email')).toBeTruthy();
  });

  it('waits for a press before it calls a server the phone has never been to', async () => {
    const calls = answering();
    phone.session.servers = [];
    phone.params = { server: HOME, invite: 'i1' };
    await open();
    const before = { calls: [...calls], link: linkField().value };

    await press('Continue');

    expect(before).toEqual({ calls: [], link: LINK });
    expect(await screen.findByPlaceholderText('Email')).toBeTruthy();
  });

  it('says only the address of a server that gives no name', async () => {
    answering({ '/health': { json: { ...HEALTH, name: undefined } } });
    phone.params = { server: HOME, invite: 'i1' };

    await open();

    expect(await screen.findByText('home.test')).toBeTruthy();
  });

  it('is refused without asking anyone when it is another link', async () => {
    const calls = answering();
    await open();
    paste('https://home.test/reset?token=i1');

    await press('Continue');

    expect(screen.getByText("This isn't a KROMA invitation link.")).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('says when it no longer holds, until it is changed', async () => {
    answering({ '/invites/i1': { json: { valid: false } } });
    await open();
    paste(LINK);
    await press('Continue');
    const refused = await screen.findByText(/invitation link has expired/);

    paste('');

    expect(refused).toBeTruthy();
    expect(screen.queryByText(/invitation link has expired/)).toBeNull();
  });

  it('says when its server does not answer', async () => {
    answering({ '/health': { ok: false, status: 502 } });
    await open();
    paste(LINK);

    await press('Continue');

    expect(await screen.findByText(/server/i)).toBeTruthy();
    expect(screen.queryByPlaceholderText('Email')).toBeNull();
  });
});

describe('the account of an invited person', () => {
  beforeEach(() => {
    phone.params = { server: HOME, invite: 'i1' };
  });

  it('is made with what was typed, trimmed, and opens on the welcome', async () => {
    const calls = answering();
    await open();
    fill();

    await press('Create my account');

    await vi.waitFor(() => expect(router.startOver).toHaveBeenCalledExactlyOnceWith(WELCOME));
    expect(calls.at(-1)).toMatchObject({
      body: { email: 'ana@kroma.test', username: 'ana', password: 'a secret', inviteToken: 'i1' },
    });
    expect(phone.session.adopt).toHaveBeenCalledExactlyOnceWith(
      HOME,
      expect.objectContaining({ token: 't' }),
    );
  });

  it('is made once when Enter is pressed again meanwhile', async () => {
    const calls = answering();
    await open();
    fill();

    enter();
    enter();

    await vi.waitFor(() => expect(router.startOver).toHaveBeenCalledExactlyOnceWith(WELCOME));
    expect(registrations(calls)).toHaveLength(1);
  });

  it('is not made from fields left empty', async () => {
    const calls = answering();
    await open();
    type('Password', 'a secret');

    await act(async () => enter());

    expect(registrations(calls)).toEqual([]);
  });

  it('starts from the name and the address an admin prepared', async () => {
    answering({
      '/invites/i1': { json: { valid: true, username: 'ana', email: 'ana@kroma.test' } },
    });

    await open();
    await screen.findByPlaceholderText('Email');

    expect([field('Email'), field('Username')]).toEqual(['ana@kroma.test', 'ana']);
  });

  it('says why the server refused it, and lets them try again', async () => {
    const taken = { error: 'This username is already taken' };
    answering({ '/auth/register': { ok: false, status: 409, json: taken } });
    await open();
    fill();

    await press('Create my account');

    expect(await screen.findByText('This username is already taken')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create my account' })).toBeTruthy();
    expect(router.startOver).not.toHaveBeenCalled();
  });

  it('can be made through a provider, with the invitation in hand', async () => {
    browser.openAuthSessionAsync.mockResolvedValue({
      type: 'success',
      url: 'kroma://sso?flow=f1&code=c',
    });
    const calls = answering({
      '/auth/config': { json: { ...CONFIG, signIn: { methods: [GOOGLE] } } },
      '/auth/sso/start': {
        json: { flowId: 'f1', secret: 's', authorizeUrl: 'https://id.test/a', expiresInSec: 600 },
      },
      '/auth/sso/finish': { json: { status: 'signedIn', isNew: true, ...SESSION } },
    });
    await open();

    await press('Continue with Google');

    await vi.waitFor(() => expect(router.startOver).toHaveBeenCalledExactlyOnceWith(WELCOME));
    expect(calls.find(({ url }) => url.endsWith('/auth/sso/start'))).toMatchObject({
      body: { invite: 'i1' },
    });
    expect(phone.session.selectServer).toHaveBeenCalledWith(HOME);
    expect(screen.queryByPlaceholderText('Email')).toBeNull();
  });
});

describe('the way back from an invitation', () => {
  it('leads to the screen that opened it', async () => {
    answering();
    await open();

    await press('Back');

    expect(router.back).toHaveBeenCalledOnce();
  });

  it('leads to where the app begins when a link opened it here', async () => {
    router.canGoBack.mockReturnValue(false);
    answering();
    await open();

    await press('Back');

    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/');
  });
});
