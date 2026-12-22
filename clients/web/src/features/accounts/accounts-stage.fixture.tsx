import { type StoredSession, UserId } from '@kromatv/client/accounts';
import { I18nProvider } from '@kromatv/ui';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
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
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { AuthContext, type AuthValue } from '#web/shared/lib/providers/auth-context';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import {
  createWebTestClient,
  createWebTestRuntime,
} from '#web/shared/lib/providers/web-runtime.fixture';

const KEYBOARD = { entry: { physicalKeyboard: true } };

const host = createInputTestHost();

const nothing = () => undefined;
const settled = async () => undefined;

/** An account remembered on this device, whose access token is `<name>-access`. */
export function remembered(name: string, permissions: string[] = []): StoredSession {
  return {
    accessToken: `${name}-access`,
    user: {
      id: UserId.parse(name),
      email: `${name}@kroma.test`,
      username: name,
      createdAt: '2026-01-01T00:00:00Z',
      hasPin: false,
      permissions,
      libraries: null,
    },
  };
}

/** The session of a signed-out visitor to the server `client` stands for. */
export function sessionOf(client: object, over: Partial<AuthValue> = {}): AuthValue {
  return {
    user: null,
    ready: true,
    client: createWebTestClient(client),
    accounts: [],
    login: settled,
    loginPasskey: settled,
    enter: nothing,
    register: settled,
    activate: async () => ({ ok: true }),
    switchProfile: nothing,
    forget: nothing,
    logout: settled,
    updateUser: nothing,
    ...over,
  };
}

interface StageProps {
  router: ReturnType<typeof routerOf>;
  runtime: WebRuntime;
  auth: AuthValue;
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

function Stage({ router, runtime, auth }: Readonly<StageProps>) {
  return (
    <QueryClientProvider client={runtime.queryClient}>
      <WebRuntimeProvider value={runtime}>
        <AuthContext value={auth}>
          <I18nProvider locale="en">
            <KitProvider config={KEYBOARD}>
              <ConfirmHost>
                <RouterProvider router={router} />
              </ConfirmHost>
            </KitProvider>
          </I18nProvider>
        </AuthContext>
      </WebRuntimeProvider>
    </QueryClientProvider>
  );
}

interface Session {
  client?: object;
  auth?: Partial<AuthValue>;
}

/** Shows `ui` at `/start` of a real router, with `client` as the server and
 * `auth` as the session. Hands back the router, for where the page went. */
export async function showPage(ui: ReactNode, { client = {}, auth = {} }: Session = {}) {
  vi.spyOn(window, 'scrollTo').mockImplementation(nothing);
  const router = routerOf(ui);
  await router.load();
  await act(async () => {
    host.render(
      <Stage
        router={router}
        runtime={createWebTestRuntime(client)}
        auth={sessionOf(client, auth)}
      />,
    );
  });
  return router;
}

/** Presses the last control on screen named `name`, and lets what it began settle. */
export async function press(name: string | RegExp, role = 'button') {
  host.clearPressGuard();
  const control = screen.getAllByRole(role, { name }).at(-1);
  await act(async () => {
    fireEvent.click(control ?? document.body);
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

/** Makes this browser one that can prompt for a passkey, until the globals are
 * unstubbed. */
export function withPasskeys(credentials: { create?: object; get?: object } = {}) {
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('PublicKeyCredential', nothing);
  vi.stubGlobal('navigator', {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120 Safari/537.36',
    credentials: { create: settled, get: settled, ...credentials },
  });
}
