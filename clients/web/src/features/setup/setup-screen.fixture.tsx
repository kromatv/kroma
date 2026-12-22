import { User } from '@kromatv/client/accounts';
import { GuidedFlow } from '@kromatv/ui/kit';
import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SetupPicks } from '#web/features/setup/setup-picks.component';
import { AccountModuleHost } from '#web/modules/account-module-host.component';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { PageProviders, pageHost, sessionOf } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const SETTLE_MS = 10;

/** The account that owns the server. */
export const OWNER = User.parse({
  id: 'owner',
  email: 'ana@kroma.test',
  username: 'Ana',
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
  permissions: ['users.manage', 'settings.manage'],
  libraries: null,
});

interface Stage {
  /** The domains of the client the test answers for. */
  server?: object;
  /** The calls of the module store the test answers for. */
  modules?: object;
  auth?: Partial<AuthValue>;
  locale?: 'en' | 'fr';
}

function runtimeOf(server: object, modules: object) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const runtime = createWebTestRuntime(server, () => cache);
  return { ...runtime, moduleApi: { ...runtime.moduleApi, ...modules } };
}

/** Lets the server answer, and the screen draw what it said. */
export async function settle() {
  await act(async () => {
    await new Promise((done) => {
      setTimeout(done, SETTLE_MS);
    });
  });
}

/** Shows `ui` in the app of a visitor nobody signed in, unless `auth` says
 * otherwise, and waits for the first answers of the server. */
export async function showScreen(
  ui: ReactNode,
  { server = {}, modules = {}, auth = {}, locale = 'en' }: Stage = {},
) {
  const runtime = runtimeOf(server, modules);
  pageHost.render(
    <PageProviders runtime={runtime} session={sessionOf(runtime.client, auth)} locale={locale}>
      <AccountModuleHost>{ui}</AccountModuleHost>
    </PageProviders>,
  );
  await settle();
}

/** Shows one step in the frame the setup draws it in. */
export function showStep(ui: ReactNode, stage?: Stage) {
  return showScreen(
    <SetupPicks>
      <GuidedFlow.Root label="Setup">{ui}</GuidedFlow.Root>
    </SetupPicks>,
    stage,
  );
}

/** Presses the last control on screen named `name`, and lets what it began settle. */
export async function press(name: string | RegExp, role = 'button') {
  pageHost.clearPressGuard();
  const control = screen.getAllByRole(role, { name }).at(-1);
  fireEvent.click(control ?? document.body);
  await settle();
}

/** Whether the button named `name` takes a press. */
export function canPress(name: string): boolean {
  return screen.getByRole('button', { name }).getAttribute('aria-disabled') !== 'true';
}
