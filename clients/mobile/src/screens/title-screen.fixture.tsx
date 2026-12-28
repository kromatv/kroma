import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { type ReactNode } from 'react';
import { vi } from 'vitest';
import { stackStub } from '#mobile/components/stack.fixture';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';

const answers: Record<string, unknown> = {};

const signedIn: { user: { permissions: string[] } | null } = { user: null };

const playing: { device: { name: string } | null } = { device: null };

/** The phone a title's page opens on: what its server answers by path, the
 *  route it stands at, and every press that leaves the page. `held` is what it
 *  has downloaded. */
export const phone = {
  ...catalogueClient(answers),
  answers,
  held: new Set<string>(),
  isFocused: true,
  params: {},
  router: { push: vi.fn(), back: vi.fn(), replace: vi.fn(), canGoBack: () => true },
  play: vi.fn(),
  session: signedIn,
  cast: playing,
};

/** Puts the phone back as it was before a test touched it. */
export function resetPhone(): void {
  for (const path of Object.keys(answers)) {
    Reflect.deleteProperty(answers, path);
  }
  Object.assign(phone, { params: {}, isFocused: true });
  phone.held.clear();
  phone.asked.length = 0;
  phone.session.user = null;
  phone.cast.device = null;
}

/** Draws `page` over a fresh query cache. */
export function openPage(page: ReactNode) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(page, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queries}>{children}</QueryClientProvider>
    ),
  });
}

/** `expo-router`, standing at `phone.params`. */
export const routerStub = {
  Stack: stackStub,
  Redirect: ({ href }: Readonly<{ href: string }>) => <p>{`sent to ${href}`}</p>,
  useIsFocused: () => phone.isFocused,
  useLocalSearchParams: () => phone.params,
  useRouter: () => phone.router,
};

/** The translator: a key, then the values it was given. */
export const i18nStub = {
  useT: () => (key: string, vars?: Record<string, string | number>) =>
    [key, ...Object.values(vars ?? {})].join(' '),
};

/** What plays on the television of `phone.cast`, or on the phone. */
export const playStub = {
  usePlay: () => ({ play: phone.play, device: phone.cast.device }),
};

/** What gets the title ready, by its id. */
export const readyToPlayStub = {
  ReadyToPlay: ({ id }: Readonly<{ id: string }>) => <p>{`${id} got ready`}</p>,
};

/** The session of `phone.session`, on the phone's server. */
export const sessionStub = {
  useClient: () => phone.client,
  useSession: () => ({ status: 'signedIn', user: phone.session.user }),
};

/** The downloads of a phone that holds `phone.held`. */
export const downloadsStub = {
  useDownloads: () => ({
    entries: [],
    stateFor: (id: string) => ({ status: phone.held.has(id) ? 'done' : 'none', progress: 0 }),
    canDownload: () => true,
    start: vi.fn(),
  }),
};
