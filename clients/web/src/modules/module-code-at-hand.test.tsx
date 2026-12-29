import {
  createEventBus,
  createHostBase,
  type KromaHost,
  type ModuleHostState,
  ModuleHostStateProvider,
  type ModuleRoute,
  NO_MODULE_HOST,
} from '@kromatv/module-sdk';
import { onScreen } from '@kromatv/ui/testing';
import { act, render } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ModuleCodeAtHand } from './module-code-at-hand.component';
import { lazyInModule } from './page-code';

const auth = vi.hoisted(() => ({ useAuth: () => ({ user: { id: 'u1', permissions: [] } }) }));

vi.mock('#web/shared/lib/providers/auth', () => auth);

const host: KromaHost = {
  ...createHostBase(
    () => ({
      client: { baseUrl: '', authHeaders: () => ({}) },
      user: null,
      t: (key) => key,
      locale: 'en',
      navigate: () => undefined,
    }),
    createEventBus(),
  ),
  getModuleApi: () => undefined,
};

const load = vi.fn(async (_page: string) => ({ default: () => null }));
const ready = vi.fn(async () => undefined);

const page = (moduleId: string, path: string): ModuleRoute => ({
  moduleId,
  path,
  component: lazyInModule(() => load(`${moduleId} ${path}`)),
});

const link = (moduleId: string, to: string, requires?: string) => ({
  moduleId,
  to,
  requires,
  label: to,
  section: 'media',
});

const ROUTES = [
  page('torrents', 'downloads'),
  page('torrents', 'naming'),
  page('torrents', 'downloads/one'),
  page('notes', 'downloads'),
];

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const open = (state: Partial<ModuleHostState>) =>
  render(
    onScreen(
      <ModuleHostStateProvider value={{ ...NO_MODULE_HOST, host, ...state }}>
        <ModuleCodeAtHand ready={ready} />
      </ModuleHostStateProvider>,
    ),
  );

beforeEach(() => {
  vi.useFakeTimers();
  load.mockClear();
  ready.mockClear();
});

it('fetches the pages the menu links to once the first page has settled', async () => {
  const nav = [link('torrents', '/admin/downloads'), link('torrents', '/admin/naming', 'manage')];
  open({ nav, routes: ROUTES });
  await pass(2999);
  expect(ready).not.toHaveBeenCalled();

  await pass(1);

  expect(load.mock.calls).toEqual([['torrents downloads']]);
  expect(ready.mock.invocationCallOrder[0]).toBeLessThan(load.mock.invocationCallOrder[0] ?? 0);
});

it('fetches nothing when the menu links to no module', async () => {
  open({ routes: ROUTES });

  await pass(3000);

  expect(ready).not.toHaveBeenCalled();
});

it.each([
  ['before the modules have started', { host: null }],
  ['once the page is gone', {}],
])('fetches nothing %s', async (_, state) => {
  const { unmount } = open({ nav: [link('notes', '/downloads')], routes: ROUTES, ...state });
  await pass(1000);

  unmount();
  await pass(5000);

  expect(ready).not.toHaveBeenCalled();
});
