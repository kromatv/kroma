// @vitest-environment jsdom
import type { KromaHost, ModuleRoute } from '@kromatv/module-sdk';
import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { Fragment, type ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const lookup = vi.hoisted(() => ({
  host: { i18n: { t: (key: string) => key, locale: 'en' } } as unknown as KromaHost | null,
  match: { kind: 'unknown' } as
    | { kind: 'page'; route: ModuleRoute }
    | { kind: 'disabled' }
    | { kind: 'unknown' },
}));

vi.mock('#web/modules/module-host-provider.component', () => ({
  useModuleHostValue: () => lookup.host,
  useModuleRouteMatch: () => lookup.match,
  useModuleT: () => (key: string) => key,
}));

import { ModuleRouteOutlet } from './module-route-outlet.component';

afterEach(cleanup);

function show(frame: (props: { children: ReactNode }) => ReactNode = Fragment) {
  render(
    onScreen(
      <ModuleRouteOutlet path="torrents" notFound={<Text>the 404 page</Text>} frame={frame} />,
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
  lookup.match = {
    kind: 'page',
    route: {
      moduleId: 'tv.kroma.torrents',
      path: 'torrents',
      component: () => <Text>the torrents page</Text>,
    },
  };

  show();

  expect(screen.getByText('the torrents page')).toBeTruthy();
});

it('says the module is unavailable when a disabled module claims the path', () => {
  lookup.match = { kind: 'disabled' };

  show();

  expect(screen.getByText('Module unavailable')).toBeTruthy();
  expect(screen.queryByText('the 404 page')).toBeNull();
});

it('hands over to the 404 page when no module claims the path', () => {
  lookup.match = { kind: 'unknown' };

  show();

  expect(screen.getByText('the 404 page')).toBeTruthy();
  expect(screen.queryByText('Module unavailable')).toBeNull();
});

it("puts a module's page in the shell's frame, and the 404 page outside it", () => {
  lookup.match = {
    kind: 'page',
    route: {
      moduleId: 'tv.kroma.torrents',
      path: 'torrents',
      component: () => <Text>the torrents page</Text>,
    },
  };
  show(Gutters);
  expect(screen.getByText("the shell's gutters")).toBeTruthy();
  cleanup();

  lookup.match = { kind: 'unknown' };
  show(Gutters);

  expect(screen.getByText('the 404 page')).toBeTruthy();
  expect(screen.queryByText("the shell's gutters")).toBeNull();
});
