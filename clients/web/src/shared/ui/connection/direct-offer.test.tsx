// @vitest-environment jsdom

import type { DirectOutcome } from '@kromatv/core';
import type { DirectConnectionView } from '@kromatv/ui';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  pageHost,
  PageProviders,
  pendingAnswer,
  press,
} from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const route = vi.hoisted((): { view: DirectConnectionView } => ({
  view: { askable: false, connectNow: vi.fn(), recheck: vi.fn() },
}));

vi.mock('#web/shared/lib/connection/direct-connection', () => ({
  useDirectRoute: () => route.view,
}));

const { DirectOffer } = await import('./direct-offer.component');

const OFFER = 'You are on the same network as your server';
const CONNECT = 'Connect directly';

function show(view: Partial<DirectConnectionView>) {
  route.view = { askable: true, connectNow: vi.fn(), recheck: vi.fn(), ...view };
  pageHost.render(
    <PageProviders runtime={createWebTestRuntime({ baseUrl: 'https://kroma.test' })}>
      <DirectOffer />
    </PageProviders>,
  );
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('says nothing where no direct route is waiting for a permission', () => {
  show({ askable: false });

  expect(screen.queryByText(OFFER)).toBeNull();
});

it('says what a direct connection brings and what the browser will ask', () => {
  show({});

  expect(screen.getByText(OFFER)).toBeTruthy();
  expect(screen.getByText(/Your browser will ask for access/)).toBeTruthy();
});

it('keeps the button busy while the server is tried, then says it did not answer', async () => {
  const { promise, answer } = pendingAnswer<DirectOutcome>();
  show({ connectNow: () => promise });

  await press(CONNECT);
  const busy = screen.getByRole('button', { name: CONNECT }).getAttribute('aria-busy');
  answer({ kind: 'unknown' });

  expect(await screen.findByText(/The server did not answer/)).toBeTruthy();
  expect(busy).toBe('true');
  expect(screen.getByRole('button', { name: CONNECT }).getAttribute('aria-busy')).not.toBe('true');
});

it('says nothing went wrong once the server answers directly', async () => {
  show({ connectNow: () => Promise.resolve({ kind: 'direct', route: 'http://192.168.1.2:4040' }) });

  await press(CONNECT);

  expect(screen.queryByText(/The server did not answer/)).toBeNull();
});

it('is not offered again once turned down, on this visit or the next', async () => {
  show({});

  await press("Don't offer again");
  expect(screen.queryByText(OFFER)).toBeNull();
  cleanup();
  show({});

  expect(screen.queryByText(OFFER)).toBeNull();
});
