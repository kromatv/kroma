// @vitest-environment jsdom

import { ModuleInfo } from '@kromatv/client/modules';
import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  failingSetupNative,
  lampsNative,
  notesNative,
  THROWING_NATIVE,
} from './native-bundle.fixture';

const SERVER = 'https://media.example';

interface AppState {
  client: unknown;
  listed: unknown[];
  scripts: Map<string, string>;
  push: ReturnType<typeof vi.fn>;
  browse: ReturnType<typeof vi.fn>;
  path: string[] | string;
}

const app = vi.hoisted((): AppState => ({
  client: null,
  listed: [],
  scripts: new Map(),
  push: vi.fn(),
  browse: vi.fn(),
  path: ['notes'],
}));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => app.client,
  useSession: () => ({ user: { id: 'u1', permissions: [] } }),
}));
vi.mock('expo-router', () => ({
  useRouter: () => ({ push: app.push }),
  useLocalSearchParams: () => ({ path: app.path }),
}));
vi.mock('expo-web-browser', () => ({ openBrowserAsync: app.browse }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/components/ui', () => ({
  Screen: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));
vi.mock('#mobile/components/page-header.component', () => ({
  PageHeader: ({ title = 'no title' }: Readonly<{ title?: string }>) => (
    <Text>{`Header with ${title}`}</Text>
  ),
}));
vi.mock('#mobile/components/console-screen.component', () => ({
  ConsoleScreen: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));

const { AppModuleHost } = await import('./app-module-host.component');
const { AppModulePanels } = await import('./app-module-panels.component');
const { default: AdminModulePage } =
  await import('#mobile/screens/admin-module-page-screen.component');
const { default: ModulePage } = await import('#mobile/screens/module-page-screen.component');

let revision = 0;

function signIn() {
  app.client = {
    baseUrl: SERVER,
    authHeaders: () => ({}),
    modules: { list: () => Promise.resolve(app.listed) },
  };
}

function serve(scripts: Record<string, string>) {
  revision += 1;
  const stamp = revision.toString(16).padStart(8, '0');
  app.listed = Object.keys(scripts).map((id) =>
    ModuleInfo.parse({ id, name: id, enabled: true, frontend: { revision: stamp, native: true } }),
  );
  app.scripts = new Map(
    Object.entries(scripts).map(([id, script]) => [
      `${SERVER}/modules/${id}@${stamp}/native.js`,
      script,
    ]),
  );
}

function answer(url: string): Promise<Response> {
  const script = app.scripts.get(url);
  return Promise.resolve(new Response(script ?? 'not found', { status: script ? 200 : 404 }));
}

function show(ui: ReactNode) {
  return render(onScreen(<AppModuleHost>{ui}</AppModuleHost>));
}

beforeEach(() => {
  signIn();
  vi.stubGlobal('fetch', vi.fn(answer));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("draws a module's settings panels on its console page", async () => {
  serve({ 'tv.acme.notes': notesNative() });

  show(<AppModulePanels moduleId="tv.acme.notes" heading={<Text>Its panels</Text>} />);

  expect(await screen.findByText('Notes panel for u1')).toBeTruthy();
  expect(screen.getByText('Its panels')).toBeTruthy();
});

it('says why a module whose script throws draws nothing, and draws the others', async () => {
  serve({ 'tv.acme.broken': THROWING_NATIVE, 'tv.acme.notes': notesNative() });

  show(
    <>
      <AppModulePanels moduleId="tv.acme.broken" heading={<Text>Broken panels</Text>} />
      <AppModulePanels moduleId="tv.acme.notes" heading={<Text>Notes panels</Text>} />
    </>,
  );

  expect(await screen.findByText(/the host provides no "react-dom"/)).toBeTruthy();
  expect(screen.getByText('Broken panels')).toBeTruthy();
  expect(await screen.findByText('Notes panel for u1')).toBeTruthy();
});

it("renders a module's page at its route in the console", async () => {
  serve({ 'tv.acme.notes': notesNative() });
  app.path = ['notes', 'archive'];

  show(<AdminModulePage />);

  expect(await screen.findByText('The archived notes')).toBeTruthy();
});

it("renders a module's page outside the console under a header that leaves it its title", async () => {
  serve({ 'tv.acme.lamps': lampsNative() });
  app.path = ['lamps'];

  show(<ModulePage />);

  expect(await screen.findByText('Lamps through the account mount')).toBeTruthy();
  expect(screen.getByText('Header with no title')).toBeTruthy();
});

it('says a page no module registered is unavailable', async () => {
  serve({ 'tv.acme.lamps': lampsNative() });
  app.path = ['lamps', 'gone'];

  show(<ModulePage />);

  expect(await screen.findByText('Module unavailable')).toBeTruthy();
});

it('follows where a page navigates: an app screen, a module page, else the web page', async () => {
  serve({ 'tv.acme.notes': notesNative() });
  app.path = 'notes';
  show(<AdminModulePage />);
  await screen.findByText('Every note');

  fireEvent.click(screen.getByText('Module settings'));
  fireEvent.click(screen.getByText('Archive'));
  fireEvent.click(screen.getByText('Downloads'));

  expect(app.push.mock.calls).toEqual([
    ['/admin/modules/tv.acme.notes'],
    ['/admin/m/notes/archive'],
  ]);
  expect(app.browse).toHaveBeenCalledWith(`${SERVER}/admin/downloads?tab=wanted`);
});

it('still draws the panels when a module fails to start', async () => {
  serve({ 'tv.acme.notes': notesNative(), 'tv.acme.setup': failingSetupNative('tv.acme.setup') });

  show(<AppModulePanels moduleId="tv.acme.notes" heading={null} />);

  expect(await screen.findByText('Notes panel for u1')).toBeTruthy();
});

it('loads the modules again when another session signs in', async () => {
  serve({ 'tv.acme.notes': notesNative() });
  const panels = (
    <>
      <AppModulePanels moduleId="tv.acme.notes" heading={null} />
      <AppModulePanels moduleId="tv.acme.broken" heading={null} />
    </>
  );
  const view = show(panels);
  await screen.findByText('Notes panel for u1');

  signIn();
  serve({ 'tv.acme.notes': notesNative(), 'tv.acme.broken': THROWING_NATIVE });

  view.rerender(onScreen(<AppModuleHost>{panels}</AppModuleHost>));

  expect(await screen.findByText(/the host provides no "react-dom"/)).toBeTruthy();
});
