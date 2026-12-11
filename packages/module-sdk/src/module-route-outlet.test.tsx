// @vitest-environment jsdom
import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { Fragment, type ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import { createEventBus } from './bus';
import type { KromaHost } from './host';
import type { ModuleComponentProps } from './module';
import { ModuleHostStateProvider, type ModuleHostState, NO_MODULE_HOST } from './module-host';
import { ModuleRouteOutlet } from './module-route-outlet.component';
import type { ModuleRoute } from './registry';

afterEach(cleanup);

const HOST: KromaHost = {
  api: { get: () => Promise.reject(new Error('offline')), listModules: () => Promise.resolve([]) },
  auth: { userId: 'u1', can: () => true },
  i18n: { t: (key) => key, locale: 'en' },
  nav: { navigate: () => undefined },
  bus: createEventBus(),
  getModuleApi: () => undefined,
};

function TorrentsPage({ host }: Readonly<ModuleComponentProps>) {
  return <Text>{`the torrents page in ${host.i18n.locale}`}</Text>;
}

const TORRENTS: ModuleRoute = {
  moduleId: 'tv.kroma.torrents',
  path: 'torrents',
  component: TorrentsPage,
};

interface Mounted {
  host?: KromaHost | null;
  routes?: ModuleRoute[];
  disabled?: string[];
  frame?: (props: { children: ReactNode }) => ReactNode;
}

function hostWith(
  host: KromaHost | null,
  routes: ModuleRoute[],
  disabled: string[],
): ModuleHostState {
  return { ...NO_MODULE_HOST, host, routes, disabledIds: new Set(disabled) };
}

function show({ host = HOST, routes = [], disabled = [], frame = Fragment }: Mounted) {
  render(
    onScreen(
      <ModuleHostStateProvider value={hostWith(host, routes, disabled)}>
        <ModuleRouteOutlet path="torrents" notFound={<Text>the 404 page</Text>} frame={frame} />
      </ModuleHostStateProvider>,
    ),
  );
}

function Gutters({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <Text>the shell's gutters</Text>
      {children}
    </>
  );
}

it('renders the page of the module that claims the path', () => {
  show({ routes: [TORRENTS] });

  expect(screen.getByText('the torrents page in en')).toBeTruthy();
});

it('says the module is unavailable when a disabled module claims the path', () => {
  show({ routes: [TORRENTS], disabled: ['tv.kroma.torrents'] });

  expect(screen.getByText('Module unavailable')).toBeTruthy();
  expect(screen.queryByText('the 404 page')).toBeNull();
});

it('hands over to the 404 page when no module claims the path', () => {
  show({});

  expect(screen.getByText('the 404 page')).toBeTruthy();
  expect(screen.queryByText('Module unavailable')).toBeNull();
});

it('holds the page in place while modules still start', () => {
  show({ host: null, routes: [TORRENTS] });

  expect(screen.queryByText('the torrents page in en')).toBeNull();
  expect(screen.queryByText('the 404 page')).toBeNull();
});

it("puts a module's page in the shell's frame, and the 404 page outside it", () => {
  show({ routes: [TORRENTS], frame: Gutters });
  expect(screen.getByText("the shell's gutters")).toBeTruthy();
  cleanup();

  show({ frame: Gutters });

  expect(screen.getByText('the 404 page')).toBeTruthy();
  expect(screen.queryByText("the shell's gutters")).toBeNull();
});
