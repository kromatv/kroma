import { useAppPlatform } from '@kromatv/app';
import {
  createMemoryHistory,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { Route } from './__root';

const runtime = createWebTestRuntime({});

function Page() {
  const { client } = useAppPlatform();
  const isServed = useWebRuntime() === runtime && client === runtime.client;
  return <p>{isServed ? 'the page, served' : 'the page, alone'}</p>;
}

async function prerendered() {
  const home = createRoute({ getParentRoute: () => Route, path: '/', component: Page });
  const router = createRouter({
    routeTree: Route.addChildren([home]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    context: { runtime, queryClient: runtime.queryClient },
  });
  await router.load();
  return renderToString(<RouterProvider router={router} />);
}

const inOrder = (html: string, marks: readonly string[]) => marks.map((mark) => html.indexOf(mark));

describe('the document the server prerenders', () => {
  let html = '';

  beforeAll(async () => {
    html = await prerendered();
  });

  it('is dark, and French until the language of the visitor is known', () => {
    expect(html).toMatch(/^<html lang="fr" data-theme="dark">/);
  });

  it('starts both fonts before the stylesheet that names them', () => {
    const places = inOrder(html, [
      'hanken-grotesk-latin.woff2',
      'schibsted-grotesk-latin.woff2',
      'rel="stylesheet"',
      'data-href="kroma-boot"',
    ]);

    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((one, other) => one - other));
  });

  it('shows the KROMA picture where its link is shared', () => {
    expect(html).toContain('<meta property="og:image" content="https://kroma.tv/cards/home.jpg"/>');
  });

  it('can be installed, and fills a phone to its edges', () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest"/>');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('<title>KROMA</title>');
  });

  it('draws the route with the server and the browser within its reach, then the boot screen', () => {
    const places = inOrder(html, [
      'class="kroma-routes"',
      'the page, served',
      'class="kroma-boot"',
    ]);

    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((one, other) => one - other));
  });

  it('holds a place for the notices over the page', () => {
    expect(html.indexOf('aria-live="polite"')).toBeGreaterThan(html.indexOf('class="kroma-boot"'));
  });
});
