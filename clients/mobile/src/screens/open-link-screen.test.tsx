import type { User } from '@kromatv/client/accounts';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asked,
  makeClient,
  person,
  resetServers,
  serve,
} from '#mobile/lib/session/home-servers.fixture';

const phone = vi.hoisted((): { page: string | undefined } => ({ page: undefined }));
const router = vi.hoisted(() => ({
  back: vi.fn(),
  replace: vi.fn(),
  canGoBack: vi.fn(() => true),
  startOver: vi.fn(),
}));

vi.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => <p>{`to ${href}`}</p>,
  useLocalSearchParams: () => ({ page: phone.page }),
  useRouter: () => router,
}));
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
vi.mock('#mobile/lib/start-over.hook', () => ({ useStartOver: () => router.startOver }));
vi.mock('#mobile/lib/i18n', async () => ({ useT: (await import('@kromatv/ui')).useT }));
vi.mock('#mobile/lib/local-ip', () => ({ getDeviceLocalIp: () => Promise.resolve(null) }));
vi.mock('#mobile/components/gate-settings.component', () => ({ GateSettings: () => null }));
vi.mock('#mobile/components/ui', () => import('#mobile/components/ui/states.component'));

const { SessionProvider, useSession } = await import('#mobile/lib/session');
const { resetKeychain } = await import('#mobile/lib/keychain.fixture');
const { saveAccounts, saveActive } = await import('#mobile/lib/storage');
const { hasAgreedTo } = await import('#mobile/lib/links/agreed-servers');
const { holdLink, useHeldLink } = await import('#mobile/lib/links/held-link');
const { default: OpenLink } = await import('../app/open');

const HOME = 'https://home.test';
const OTHER = 'https://other.test';
const FILM = `${OTHER}/movies/m1`;
const HEALTH = { status: 'ok', version: '1.0.0', ffprobe: true, libraries: 0, items: 0, shows: 0 };
const SECRETS = /mia-access|leo-access|mia-bearer/;

const mia = person('mia');
const leo = person('leo');
const account = (user: User, serverUrl: string) => ({
  serverUrl,
  accessToken: `${user.id}-access`,
  user,
});

const originOf = (call: string) => new URL(call.slice(call.indexOf(' ') + 1)).origin;
const sentToOther = () => asked.filter(({ call }) => originOf(call) === OTHER);
const held = () => renderHook(useHeldLink).result.current;

function Standing() {
  const { status, serverUrl } = useSession();
  return <p>{`${status} on ${serverUrl}`}</p>;
}

async function open(page?: string) {
  phone.page = page;
  render(
    <I18nProvider locale="en">
      <KitProvider config={{}}>
        <SessionProvider>
          <Standing />
          <OpenLink />
        </SessionProvider>
      </KitProvider>
    </I18nProvider>,
  );
  await waitFor(() => expect(screen.queryByText(/booting/)).toBeNull());
}

const proceed = () =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: 'Continue' })));

beforeEach(async () => {
  resetServers();
  resetKeychain();
  holdLink(null);
  router.replace.mockReset();
  router.startOver.mockReset();
  await saveAccounts([account(mia, HOME)]);
  await saveActive({ serverUrl: HOME, userId: 'mia' });
  serve(`POST ${HOME}/auth/token`, { json: { token: 'mia-bearer', user: mia } });
  serve(`GET ${OTHER}/health`, { json: HEALTH });
});

describe('a link to a server this phone has never been to', () => {
  it('names the server and sends it nothing before the press', async () => {
    await open(FILM);

    expect(screen.getByText('A link to KROMA')).toBeTruthy();
    expect(screen.getByText('other.test')).toBeTruthy();
    expect(screen.getByText(/only if you know this server/)).toBeTruthy();
    expect(sentToOther()).toEqual([]);
  });

  it('never sends it what opens an account of this phone', async () => {
    await open(FILM);

    await proceed();

    expect(sentToOther()).toMatchObject([{ call: `GET ${OTHER}/health`, authorization: null }]);
    expect(JSON.stringify(sentToOther())).not.toMatch(SECRETS);
  });

  it('leads to its sign-in form, and keeps the link for after it', async () => {
    await open(FILM);

    await proceed();

    expect(router.startOver).toHaveBeenCalledExactlyOnceWith('/sign-in?phase=form');
    expect(screen.getByText(`signedOut on ${OTHER}`)).toBeTruthy();
    expect(held()).toEqual({ page: new URL(FILM), approved: true });
  });

  it('leaves the session open when it does not answer', async () => {
    serve(`GET ${OTHER}/health`, { status: 502 });
    await open(FILM);

    await proceed();

    expect(screen.getByText('KROMA server not found')).toBeTruthy();
    expect(screen.getByText(`signedIn on ${HOME}`)).toBeTruthy();
    expect(router.startOver).not.toHaveBeenCalled();
    expect(held()).toBeNull();
  });
});

describe('a link to a server a profile of this phone is on', () => {
  beforeEach(() => saveAccounts([account(mia, HOME), account(leo, OTHER)]));

  it('leads to the profiles with no question, without calling the server itself', async () => {
    await open(FILM);

    expect(await screen.findByText(`signedOut on ${OTHER}`)).toBeTruthy();
    expect(router.startOver).toHaveBeenCalledExactlyOnceWith('/sign-in');
    expect(held()).toEqual({ page: new URL(FILM), approved: true });
    expect(sentToOther()).toEqual([]);
  });

  it('still asks before an invitation', async () => {
    await open(`${OTHER}/join?invite=i1`);

    expect(screen.getByText("You're invited")).toBeTruthy();
    expect(router.startOver).not.toHaveBeenCalled();
  });
});

describe('an invitation', () => {
  it('opens the new account once the person agreed to its server', async () => {
    await open(`${OTHER}/join?invite=i1`);
    const agreedBefore = hasAgreedTo(OTHER);

    await proceed();

    expect(agreedBefore).toBe(false);
    expect(screen.getByText("You're invited")).toBeTruthy();
    expect(hasAgreedTo(OTHER)).toBe(true);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith({
      pathname: '/join',
      params: { server: OTHER, invite: 'i1' },
    });
    expect(sentToOther()).toEqual([]);
    expect(screen.getByText(`signedIn on ${HOME}`)).toBeTruthy();
  });
});

describe('leaving the question', () => {
  it('goes back to where the person was', async () => {
    await open(FILM);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Back' })));

    expect(router.back).toHaveBeenCalledOnce();
    expect(sentToOther()).toEqual([]);
  });

  it.each([undefined, 'file:///etc/hosts', 'https://home.test@other.test/'])(
    'goes to where the app begins for a link that leads nowhere: %s',
    async (page) => {
      await open(page);

      expect(screen.getByText('to /')).toBeTruthy();
    },
  );
});
