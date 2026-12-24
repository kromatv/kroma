import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { type ReactNode, type Ref, useImperativeHandle, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { vi } from 'vitest';
import { stackStub } from '#mobile/components/stack.fixture';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';

const answers: Record<string, unknown> = {};

const signedIn: { user: { permissions: string[] } | null } = { user: null };

const playing: { device: { name: string } | null } = { device: null };

/** The phone a title's page opens on: what its server answers by path, the
 *  route it stands at, and every press that leaves the page. */
export const phone = {
  ...catalogueClient(answers),
  answers,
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
  Object.assign(phone, { params: {} });
  phone.asked.length = 0;
  phone.session.user = null;
  phone.cast.device = null;
  phone.router.push.mockClear();
  phone.router.back.mockClear();
  phone.play.mockClear();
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
  useLocalSearchParams: () => phone.params,
  useRouter: () => phone.router,
};

/** `react-native-reanimated` with plain views and values that hold still. */
export const reanimatedStub = {
  default: { ScrollView, View },
  useAnimatedStyle: () => ({}),
  useSharedValue: (value: number) => ({ value, set: vi.fn() }),
  useAnimatedScrollHandler: () => undefined,
};

/** The translator: a key, then the values it was given. */
export const i18nStub = {
  useT: () => (key: string, vars?: Record<string, string | number>) =>
    [key, ...Object.values(vars ?? {})].join(' '),
};

/** The session of `phone.session`, on the phone's server. */
export const sessionStub = {
  useClient: () => phone.client,
  useSession: () => ({ status: 'signedIn', user: phone.session.user }),
};

/** A phone that holds no download. */
export const downloadsStub = {
  useDownloads: () => ({
    entries: [],
    stateFor: () => ({ status: 'none', progress: 0 }),
    canDownload: () => true,
    start: vi.fn(),
  }),
};

interface SheetProps {
  ref: Ref<{ present(): void; dismiss(): void }>;
  children: ReactNode;
}

function Sheet({ ref, children }: Readonly<SheetProps>) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(ref, () => ({
    present: () => setOpen(true),
    dismiss: () => setOpen(false),
  }));
  return open ? children : null;
}

/** `@gorhom/bottom-sheet`, drawn in place once presented. */
export const bottomSheetStub = {
  BottomSheetModal: Sheet,
  BottomSheetView: ({ children }: Readonly<{ children: ReactNode }>) => children,
};
