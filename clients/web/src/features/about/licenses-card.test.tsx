// @vitest-environment jsdom

import type { Licenses } from '@kromatv/client/licenses';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { LicensesCard } from './licenses-card.component';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SERVER: Licenses = {
  texts: ['Permission is hereby granted', 'Apache License\nVersion 2.0, January 2004'],
  entries: [
    {
      kind: 'crate',
      name: 'serde',
      version: '1.0.228',
      license: 'MIT OR Apache-2.0',
      source: 'https://github.com/serde-rs/serde',
      texts: [0, 1],
    },
    { kind: 'crate', name: 'tokio', version: '1.48.0', license: 'MIT', source: null, texts: [0] },
  ],
};

const WEB: Licenses = {
  texts: [],
  entries: [
    { kind: 'npm', name: 'react', version: '19.2.0', license: 'MIT', source: null, texts: [] },
  ],
};

const TYPED = { entry: { physicalKeyboard: true } };

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

function answer(server: Response, web: Response) {
  return vi.fn(async (url: string) => (url.endsWith('/api/licenses') ? server : web));
}

async function mount(fetch: ReturnType<typeof answer>) {
  vi.stubGlobal('fetch', fetch);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const runtime = createWebTestRuntime({}, () => cache);
  render(
    <QueryClientProvider client={cache}>
      <WebRuntimeProvider value={runtime}>
        <KitProvider config={TYPED}>
          <I18nProvider locale="en">
            <LicensesCard />
          </I18nProvider>
        </KitProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>,
  );
  await screen.findByText(/^\d+ packages?$/);
}

describe('LicensesCard', () => {
  it('lists what the server and this app ship, saying which one ships each', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    expect(screen.getByText('3 packages')).toBeTruthy();
    expect(screen.getByText('MIT · Web')).toBeTruthy();
    expect(screen.getByText('MIT OR Apache-2.0 · Server')).toBeTruthy();
  });

  it('opens a package onto every text of its notice', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.click(screen.getByLabelText('serde'));

    expect(screen.getByText('Permission is hereby granted')).toBeTruthy();
    expect(screen.getByText('Version 2.0, January 2004')).toBeTruthy();
  });

  it('titles a text after the heading it opens with, or as the license text', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.click(screen.getByLabelText('serde'));

    expect(screen.getByText('License text')).toBeTruthy();
    expect(screen.getAllByText('Apache License')).toHaveLength(2);
  });

  it('links a crate to crates.io and to its GitHub repository, in a new tab', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.click(screen.getByLabelText('serde'));

    const links = [screen.getByLabelText('crates.io'), screen.getByLabelText('GitHub')];
    expect(links.map((link) => [link.getAttribute('href'), link.getAttribute('target')])).toEqual([
      ['https://crates.io/crates/serde/1.0.228', '_blank'],
      ['https://github.com/serde-rs/serde', '_blank'],
    ]);
  });

  it('links an npm package to its page on npm', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.click(screen.getByLabelText('react'));

    expect(screen.getByRole('link', { name: 'npm' }).getAttribute('href')).toBe(
      'https://www.npmjs.com/package/react/v/19.2.0',
    );
  });

  it('opens a package in a sheet named after it, with its version and license', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.click(screen.getByLabelText('tokio'));

    const sheet = screen.getByRole('dialog', { name: 'tokio' });
    expect(within(sheet).getByText('1.48.0 · MIT')).toBeTruthy();
    expect(within(sheet).getByText('Rust · Server')).toBeTruthy();
  });

  it('says so when a package ships no text of its own', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.click(screen.getByLabelText('react'));

    expect(screen.getByText(/ships no license text/)).toBeTruthy();
  });

  it('narrows the list to what the search matches', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.change(screen.getByLabelText('Search packages'), { target: { value: 'apache' } });

    expect(screen.getByText('1 of 3')).toBeTruthy();
    expect(screen.queryByLabelText('react')).toBeNull();
  });

  it('narrows the list to one kind of package, each choice counting what it shows', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.click(screen.getByLabelText('Rust'));

    expect(screen.getByText('2 of 3')).toBeTruthy();
    expect(screen.getByLabelText('serde')).toBeTruthy();
    expect(screen.queryByLabelText('react')).toBeNull();
  });

  it('counts each kind among what the search matches', async () => {
    await mount(answer(json(SERVER), json(WEB)));

    fireEvent.change(screen.getByLabelText('Search packages'), { target: { value: 'react' } });
    fireEvent.click(screen.getByLabelText('Rust'));

    expect(screen.getByText('0 of 3')).toBeTruthy();
    expect(screen.getByText('No package matches this search.')).toBeTruthy();
  });

  it("lists this app's packages when the server's cannot be read", async () => {
    await mount(answer(new Response('', { status: 500 }), json(WEB)));

    expect(screen.getByText('1 package')).toBeTruthy();
    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
  });

  it('lists the server alone where this build carries no licenses file', async () => {
    await mount(answer(json(SERVER), new Response('<!doctype html>', { status: 200 })));

    expect(screen.getByText('2 packages')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Package type' })).toBeNull();
  });
});
