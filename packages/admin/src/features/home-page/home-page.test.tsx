import type { HomeArrangement } from '@kromatv/client/admin';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, press } from '@kromatv/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { HomePageScreen } from '#admin/features/home-page/home-page.component';
import { answeringClient, ConsoleStage, signedIn } from '#admin/shared/platform/console.fixture';

const KINDS = ['for-you', 'trending', 'my-list'];
const { render } = createInputTestHost();

function page(stored: HomeArrangement = { order: [], hidden: [] }) {
  const sent: unknown[] = [];
  const client = answeringClient({
    'GET /admin/home/rows': { kinds: KINDS, ...stored },
    'PUT /admin/home/rows': (next: HomeArrangement) => {
      sent.push(next);
      return { kinds: KINDS, ...next };
    },
  });
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <ConsoleStage client={client} user={signedIn(['settings.manage'])}>
        <HomePageScreen />
      </ConsoleStage>
    </KitProvider>,
  );
  return sent;
}

const toggle = (name: string) => screen.findByRole('switch', { name });
const isOn = async (name: string) => (await toggle(name)).getAttribute('aria-checked') === 'true';
const names = () =>
  screen.queryAllByText(/^(For you|Trending now|My list)$/).map((node) => node.textContent);

it('lists the rows in the order of the admin, with what each one shows', async () => {
  page({ order: ['my-list'], hidden: ['trending'] });

  expect(await isOn('Show My list')).toBe(true);
  expect(await isOn('Show Trending now')).toBe(false);
  expect(await isOn('Automatic order')).toBe(false);
  expect(names()).toEqual(['My list', 'For you', 'Trending now']);
  expect(screen.getByText('What people watch the most right now')).toBeTruthy();
});

it('hides a row for everyone and leaves the order automatic', async () => {
  const sent = page();

  press(await toggle('Show For you'));

  await waitFor(async () => expect(await isOn('Show For you')).toBe(false));
  expect(sent).toEqual([{ order: [], hidden: ['for-you'] }]);
  expect(await isOn('Automatic order')).toBe(true);
});

it('fixes the order of every row once one moves, and gives it back to the server', async () => {
  const sent = page();
  await toggle('Automatic order');

  press(screen.getAllByLabelText('More actions')[0] ?? document.body);
  press(await screen.findByText('Move For you down'));
  await waitFor(() => expect(names()).toEqual(['Trending now', 'For you', 'My list']));
  expect(await isOn('Automatic order')).toBe(false);
  press(await toggle('Automatic order'));

  await waitFor(() => expect(names()).toEqual(['For you', 'Trending now', 'My list']));
  expect(sent).toEqual([
    { order: ['trending', 'for-you', 'my-list'], hidden: [] },
    { order: [], hidden: [] },
  ]);
});

it('says why a change was not saved', async () => {
  const client = answeringClient({
    'GET /admin/home/rows': { kinds: KINDS, order: [], hidden: [] },
    'PUT /admin/home/rows': Response.json({ error: 'The disk is full' }, { status: 500 }),
  });
  render(
    <ConsoleStage client={client} user={signedIn(['settings.manage'])}>
      <HomePageScreen />
    </ConsoleStage>,
  );

  press(await toggle('Show For you'));

  expect(await screen.findByText(/The disk is full/)).toBeTruthy();
  expect(await isOn('Show For you')).toBe(true);
});
