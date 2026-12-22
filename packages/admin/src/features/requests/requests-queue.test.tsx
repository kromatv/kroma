// @vitest-environment jsdom
import { type Permission, User } from '@kromatv/client/accounts';
import type { MediaRequest } from '@kromatv/client/requests';
import { KitProvider, Toaster } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RequestsQueue } from '#admin/features/requests/requests-queue.component';
import type { AdminTarget } from '#admin/shared/platform/admin-platform';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { discovered, discoverEntry, mediaRequest } from '#admin/shared/titles/requests.fixture';

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

const DUNE = mediaRequest({});
const ARRIVAL = mediaRequest({
  id: 'r-2',
  title: 'Arrival',
  status: 'pending',
  requestedByName: 'tom',
});
const HEAT = mediaRequest({ id: 'r-3', title: 'Heat', status: 'downloading' });
const ALIEN = mediaRequest({ id: 'r-4', title: 'Alien', status: 'available' });
const TENET = mediaRequest({ id: 'r-5', title: 'Tenet', status: 'denied' });
const BRAZIL = mediaRequest({ id: 'r-6', title: 'Brazil', status: 'failed' });

const COUNTS = { total: 6, pending: 2, active: 1, available: 1, denied: 1, failed: 1 };

interface Queue {
  requests?: readonly MediaRequest[];
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
}

function queue({
  requests = [DUNE, ARRIVAL, HEAT, ALIEN, TENET, BRAZIL],
  answers = {},
  permissions = ['requests.manage'],
}: Queue = {}) {
  const heard: string[] = [];
  const opened: AdminTarget[] = [];
  const client = answeringClient(
    { 'GET /requests': { requests, counts: COUNTS }, ...answers },
    heard,
  );
  const user = User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });
  inputHost.render(
    <ConsoleStage client={client} user={user} opened={opened}>
      <KitProvider config={KEYBOARD}>
        <RequestsQueue />
        <Toaster />
      </KitProvider>
    </ConsoleStage>,
  );
  return { heard, opened };
}

const TITLES = ['Dune: Part Two', 'Arrival', 'Heat', 'Alien', 'Tenet', 'Brazil'];

const shown = () => TITLES.filter((title) => screen.queryByText(title));

function press(element: Element) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });

beforeEach(() => {
  windowWidth(1200);
});

afterEach(() => {
  cleanup();
  windowWidth(0);
});

describe('the requests of the library', () => {
  it('opens on the ones waiting for an answer', async () => {
    queue();

    await screen.findByText('Dune: Part Two');

    expect(shown()).toEqual(['Dune: Part Two', 'Arrival']);
  });

  it.each([
    [/^In progress/, ['Heat']],
    [/^Available/, ['Alien']],
    [/^Denied/, ['Tenet', 'Brazil']],
    [/^All/, TITLES],
  ])('narrows to %s', async (chip, titles) => {
    queue();
    await screen.findByText('Dune: Part Two');

    press(await button(chip));

    expect(shown()).toEqual(titles);
  });

  it.each([
    [' ARRI ', ['Arrival']],
    ['lea', ['Dune: Part Two']],
    ['zzz', []],
  ])('finds %j by title or by who asked', async (needle, titles) => {
    queue();
    await screen.findByText('Dune: Part Two');

    fireEvent.change(screen.getByPlaceholderText(/^Search/), { target: { value: needle } });

    expect(shown()).toEqual(titles);
  });

  it('says so when none matches', async () => {
    queue({ requests: [HEAT] });

    expect(await screen.findByText('No matching requests.')).toBeTruthy();
  });

  it('says so when nobody asked for anything', async () => {
    queue({ requests: [] });

    expect(await screen.findByText('No requests yet.')).toBeTruthy();
    expect(screen.queryByText('No matching requests.')).toBeNull();
  });

  it('opens a request from its row', async () => {
    const { opened } = queue();

    press(await screen.findByText('Arrival'));

    expect(opened).toEqual([{ to: '/admin/requests/$id', params: { id: 'r-2' } }]);
  });
});

describe('answering a request from its row', () => {
  it.each([
    ['Approve', 'POST /requests/r-1/approve', '“Dune: Part Two” approved'],
    ['Deny', 'POST /requests/r-1/deny', '“Dune: Part Two” denied'],
  ])('%s says so once done', async (name, route, said) => {
    const { heard } = queue({ requests: [DUNE], answers: { [route]: DUNE } });

    press(await button(name));

    expect(await screen.findByText(said)).toBeTruthy();
    expect(heard).toContain(route);
    await waitFor(() => expect(heard.filter((ask) => ask === 'GET /requests')).toHaveLength(2));
  });

  it('says why the server refused', async () => {
    const refused = Response.json({ error: 'The disk is full' }, { status: 507 });
    queue({ requests: [DUNE], answers: { 'POST /requests/r-1/approve': refused } });

    press(await button('Approve'));

    expect(await screen.findByText('The disk is full')).toBeTruthy();
  });

  it('is left out for an account that may not', async () => {
    queue({ permissions: [] });

    await screen.findByText('Dune: Part Two');

    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'New request' })).toBeNull();
  });
});

describe('asking for a title from the queue', () => {
  const HELD = discoverEntry({ title: 'Solaris', requestId: 'r-9' });
  const FREE = discoverEntry({ title: 'Stalker', tmdbId: 1398 });

  async function searching() {
    const asked = queue({
      answers: {
        '/discover/search': discovered([HELD, FREE]),
        'POST /requests': mediaRequest({ id: 'r-8' }),
      },
    });
    expect(screen.queryByPlaceholderText('Film or show title...')).toBeNull();
    press(await button('New request'));
    fireEvent.change(await screen.findByPlaceholderText('Film or show title...'), {
      target: { value: 'tarkovsky' },
    });
    return asked;
  }

  it('reads the queue again once one is made', async () => {
    const { heard } = await searching();

    press(await button('Request'));

    await waitFor(() => expect(heard.filter((ask) => ask === 'GET /requests')).toHaveLength(2));
    expect(heard).toContain('POST /requests');
  });

  it('closes on the request a title already has', async () => {
    const { opened } = await searching();

    press(await button(/View request|Open/));

    expect(opened).toEqual([{ to: '/admin/requests/$id', params: { id: 'r-9' } }]);
    await waitFor(() => expect(screen.queryByPlaceholderText('Film or show title...')).toBeNull());
  });
});
