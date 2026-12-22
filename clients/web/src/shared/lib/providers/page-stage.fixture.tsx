import { type User, UserId } from '@kromatv/client/accounts';
import type { Locale } from '@kromatv/i18n';
import { I18nProvider } from '@kromatv/ui';
import { ConfirmHost, KitProvider, Toaster } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, fireEvent, screen } from '@testing-library/react';
import { type ReactNode, useMemo } from 'react';
import { vi } from 'vitest';
import { AuthContext, type AuthValue } from '#web/shared/lib/providers/auth-context';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';

const KEYBOARD = { entry: { physicalKeyboard: true } };

/** Where a page under test is drawn, until the test ends. */
export const pageHost = createInputTestHost();

export const nothing = () => undefined;
export const settled = () => Promise.resolve(undefined);

/** The account called `name`. */
export function person(name: string, permissions: string[] = []): User {
  return {
    id: UserId.parse(name),
    email: `${name}@kroma.test`,
    username: name,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
    permissions,
    libraries: null,
  };
}

/** The session of a signed-out visitor to the server behind `client`. */
export function sessionOf(client: AuthValue['client'], over: Partial<AuthValue> = {}): AuthValue {
  return {
    user: null,
    ready: true,
    client,
    accounts: [],
    login: settled,
    loginPasskey: settled,
    enter: nothing,
    register: settled,
    activate: () => Promise.resolve({ ok: true }),
    switchProfile: nothing,
    forget: nothing,
    logout: settled,
    updateUser: nothing,
    ...over,
  };
}

interface ProvidersProps {
  runtime: WebRuntime;
  auth?: Partial<AuthValue>;
  locale?: Locale;
  children: ReactNode;
}

/** What the app puts around every page: its server, its session (signed out
 * but for `auth`), its language, the kit, and the hosts of its questions and
 * notices. */
export function PageProviders({
  runtime,
  auth,
  locale = 'en',
  children,
}: Readonly<ProvidersProps>) {
  const session = useMemo(() => sessionOf(runtime.client, auth), [runtime, auth]);
  return (
    <QueryClientProvider client={runtime.queryClient}>
      <WebRuntimeProvider value={runtime}>
        <AuthContext value={session}>
          <I18nProvider locale={locale}>
            <KitProvider config={KEYBOARD}>
              <ConfirmHost>{children}</ConfirmHost>
              <Toaster />
            </KitProvider>
          </I18nProvider>
        </AuthContext>
      </WebRuntimeProvider>
    </QueryClientProvider>
  );
}

function routerOf(ui: ReactNode) {
  const root = createRootRoute();
  const start = createRoute({ getParentRoute: () => root, path: '/start', component: () => ui });
  const rest = createRoute({ getParentRoute: () => root, path: '$', component: () => null });
  return createRouter({
    routeTree: root.addChildren([start, rest]),
    history: createMemoryHistory({ initialEntries: ['/start'] }),
  });
}

interface PageStage extends Pick<ProvidersProps, 'runtime' | 'auth'> {
  /** The providers this page needs besides `PageProviders`. */
  around?: (page: ReactNode) => ReactNode;
}

const alone = (page: ReactNode) => page;

/** Shows `ui` at `/start` of a real router, and waits for what it loads first.
 * Hands back the router, for where the page went. */
export async function showOnStage(ui: ReactNode, { around = alone, ...app }: PageStage) {
  vi.spyOn(window, 'scrollTo').mockImplementation(nothing);
  const router = routerOf(ui);
  await router.load();
  await act(() => {
    pageHost.render(
      <PageProviders {...app}>{around(<RouterProvider router={router} />)}</PageProviders>,
    );
    return settled();
  });
  return router;
}

/** Presses the last control on screen named `name`, and lets what it began settle. */
export async function press(name: string | RegExp, role = 'button') {
  pageHost.clearPressGuard();
  const control = screen.getAllByRole(role, { name }).at(-1);
  await act(() => {
    fireEvent.click(control ?? document.body);
    return settled();
  });
}

export function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** A server's answer that a test gives when it is ready to. */
export function pendingAnswer<T>() {
  let answer: (value: T) => void = nothing;
  let refuse: (reason: unknown) => void = nothing;
  const promise = new Promise<T>((resolve, reject) => {
    answer = resolve;
    refuse = reject;
  });
  return { promise, answer, refuse };
}
