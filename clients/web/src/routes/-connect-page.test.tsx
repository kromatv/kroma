// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { person, press } from '#web/shared/lib/providers/page-stage.fixture';
import { visitRoute } from './-route-stage.fixture';
import { Route } from './_app.connect';

vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  NearbyTvs: () => <p>the televisions nearby</p>,
}));

const connect = (at = '/connect', auth: Partial<AuthValue> = {}) =>
  visitRoute(Route, { path: '/connect', at, auth });

const chosen = () => screen.getByRole('radio', { checked: true }).textContent;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('opens on the televisions waiting on this network', async () => {
  await connect();

  expect(chosen()).toBe('On this network');
  expect(screen.getByText('the televisions nearby')).toBeTruthy();
  expect(
    screen.getByText('Pick your TV to sign it in. Nothing to scan, nothing to type.'),
  ).toBeTruthy();
});

it('takes the code of a television from anywhere, for the account signed in', async () => {
  await connect('/connect', { user: person('ana') });

  await press('With a code', 'radio');

  expect(screen.queryByText('the televisions nearby')).toBeNull();
  expect(
    screen.getByText("Enter the 4-digit code shown on your TV to connect it to ana's account."),
  ).toBeTruthy();
});

it('opens on the code a link carries', async () => {
  await connect('/connect?code=0042');

  expect(chosen()).toBe('With a code');
  expect(screen.getByDisplayValue('0042')).toBeTruthy();
  expect(
    screen.getByText('Enter the 4-digit code shown on your TV to connect it to the account.'),
  ).toBeTruthy();
});
