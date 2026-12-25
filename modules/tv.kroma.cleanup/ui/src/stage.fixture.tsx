import { User } from '@kromatv/client/accounts';
import { AdminHostProvider, ModuleScope, useAdminHost } from '@kromatv/module-sdk';
import { type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { ConfirmHost, KitProvider, Toaster } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { expect } from 'vitest';
import CleanupPage from './cleanup-page.component';

const inputHost = createInputTestHost();

const OWNER = User.parse({
  id: 'u1',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const USABLE = { folder: '/media/.bin', days: 30 };

/** What the module's server answers with, by route. A test changes it to say
 *  what the next read brings. */
export type Server = Record<string, unknown>;

function Console({ user, children }: Readonly<{ user: User | null; children: ReactNode }>) {
  const host = useAdminHost();
  return (
    <AdminHostProvider value={{ ...host, user }}>
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <ConfirmHost>{children}</ConfirmHost>
        <Toaster />
      </KitProvider>
    </AdminHostProvider>
  );
}

/** A server where nothing was ever removed, with `answers` on top. */
export function serverWith(answers: Server = {}): Server {
  return {
    'GET /bin': USABLE,
    'GET /rules': [],
    'GET /keeps': [],
    'GET /proposals': [],
    'GET /removals': [],
    ...answers,
  };
}

/** Opens the page for `user`, an admin unless a test names someone else, and
 *  waits for its first reads. */
export async function openPage(server: Server, user: User | null = OWNER): Promise<ModuleHost> {
  const host = moduleHost(server);
  const Host = host.wrapper;
  await act(() =>
    Promise.resolve(
      inputHost.render(
        <Host>
          <ModuleScope id="tv.kroma.cleanup">
            <Console user={user}>
              <Suspense fallback="waiting">
                <CleanupPage />
              </Suspense>
            </Console>
          </ModuleScope>
        </Host>,
      ),
    ),
  );
  await waitFor(() => expect(screen.queryByText('waiting')).toBeNull());
  return host;
}

/** Presses `element`, past the guard against a second press in one frame. */
export function press(element: Element): void {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

/** Presses the button named `name`, once it is there. */
export async function pressButton(name: string): Promise<void> {
  press(await screen.findByRole('button', { name }));
}

/** Presses the tab named `tab`. */
export function openTab(tab: 'list' | 'rules' | 'history'): void {
  press(screen.getByRole('radio', { name: `cleanup.tab.${tab}` }));
}

/** Opens the menu of the row named `title` and presses its `action`. */
export async function chooseIn(title: string, action: string): Promise<void> {
  await pressButton(`cleanup.optionsOf ${JSON.stringify({ title })}`);
  press(await screen.findByRole('menuitem', { name: action }));
}

/** Picks `option` in the select labelled `label`. */
export async function pick(label: string, option: string): Promise<void> {
  const named = (name: string) => name === label || name.startsWith(`${label}: `);
  press(await screen.findByRole('combobox', { name: named }));
  press(await screen.findByRole('option', { name: option }));
}

/** `count` gigabytes, as the page writes them. */
export function gigabytes(count: number): string {
  return `format.size.gigabytes ${JSON.stringify({ size: count.toFixed(1) })}`;
}

/** The dialog on screen. */
export async function dialog() {
  return within(await screen.findByRole('dialog'));
}

/** The bodies sent to `route`, in order. */
export function sentTo({ requests }: ModuleHost, route: string): unknown[] {
  return requests.filter((request) => request.route === route).map(({ body }) => body);
}
