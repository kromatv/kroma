// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { NotificationsScreen } from '#admin/features/notifications/notifications.component';

afterEach(cleanup);

const inputHost = createInputTestHost();

const signedIn = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

const KEYBOARD = { entry: { physicalKeyboard: true } };
const NOW = Date.UTC(2026, 11, 10, 20, 0);

function delivery(n: number, change: Readonly<Record<string, unknown>> = {}) {
  return {
    id: `d-${n}`,
    device: `Phone ${n}`,
    transport: 'relay',
    status: 'sent',
    createdAt: NOW,
    ...change,
  };
}

const FAILED = delivery(0, {
  status: 'failed',
  error: 'The relay refused the token',
  account: { id: 'u-1', username: 'lea' },
});

const POSTER = { name: 'poster.webp', url: '/images/poster.webp', uploadedAt: NOW, bytes: 2048 };

interface Stage {
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
  picked?: Blob;
}

function console({ answers = {}, permissions = ['settings.manage'], picked }: Stage = {}) {
  const heard: string[] = [];
  const client = answeringClient(
    {
      'GET /admin/notifications/deliveries': { deliveries: [FAILED] },
      'GET /admin/notifications/images': { images: [POSTER] },
      'POST /admin/notifications': { delivered: 2 },
      'POST /admin/notifications/image': { imageUrl: '/images/upload.webp' },
      ...answers,
    },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client} user={signedIn(permissions)} picked={picked}>
      <KitProvider config={KEYBOARD}>
        <NotificationsScreen />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function tap(element: Element | undefined) {
  inputHost.clearPressGuard();
  if (element) {
    fireEvent.click(element);
  }
}

function press(name: string | RegExp) {
  tap(screen.getAllByRole('button', { name }).at(-1));
}

function type(placeholder: string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
}

async function imagesShown() {
  await waitFor(() => {
    measureEveryBox(document);
    expect(screen.getByText('poster.webp')).toBeTruthy();
  });
}

describe('sending a notification from the console', () => {
  it('previews what is typed and sends it to the account itself', async () => {
    const heard = console();

    type('Maintenance tonight', 'Back online');
    type('The server reboots at nine.', 'Everything is up again.');
    press('Send');

    expect(await screen.findByText('Delivered to 2.')).toBeTruthy();
    expect(heard).toContain('POST /admin/notifications');
    expect(screen.getByText('Back online')).toBeTruthy();
  });

  it('waits for a title before it sends', () => {
    const heard = console();

    press('Send');

    expect(heard).not.toContain('POST /admin/notifications');
  });

  it('warns before it writes into every account', () => {
    console();

    tap(screen.getByText('Everyone'));

    expect(screen.getByText(/It cannot be unsent/)).toBeTruthy();
  });

  it('says so when nobody received it', async () => {
    console({ answers: { 'POST /admin/notifications': { delivered: 0 } } });

    type('Maintenance tonight', 'Quiet');
    tap(screen.getByRole('combobox', { name: /^Category/ }));
    tap(screen.getByRole('option', { name: 'New titles' }));
    press('Send');

    expect(await screen.findByText(/that category is muted/)).toBeTruthy();
  });

  it('says why the server refused it', async () => {
    const refused = Response.json({ error: 'The link must stay on this server' }, { status: 400 });
    console({ answers: { 'POST /admin/notifications': refused } });

    type('Maintenance tonight', 'Elsewhere');
    press('Send');

    expect(await screen.findByText('The link must stay on this server')).toBeTruthy();
  });

  it('turns away an account that cannot change the settings', () => {
    const heard = console({ permissions: ['reports.manage'] });

    expect(screen.queryByText('Preview')).toBeNull();
    expect(heard).toEqual([]);
  });
});

describe("a notification's picture", () => {
  it('is one the server already holds', async () => {
    console();

    press('Choose');
    await imagesShown();
    press('poster.webp');

    expect(await screen.findByDisplayValue('poster.webp')).toBeTruthy();
  });

  it('is uploaded from the device', async () => {
    const heard = console({ picked: new Blob(['png'], { type: 'image/png' }) });

    press('Choose');
    press('Upload');

    expect(await screen.findByDisplayValue('upload.webp')).toBeTruthy();
    expect(heard).toContain('POST /admin/notifications/image');
  });

  it('stays as it was when nothing is chosen on the device', async () => {
    const heard = console();

    press('Choose');
    press('Upload');

    await imagesShown();
    expect(heard).not.toContain('POST /admin/notifications/image');
  });

  it('says when the server has none yet', async () => {
    console({ answers: { 'GET /admin/notifications/images': { images: [] } } });

    press('Choose');

    expect(await screen.findByText('No images yet')).toBeTruthy();
  });
});

describe('the pushes already sent', () => {
  it('names the device, whose it is and why it did not arrive', async () => {
    console();

    expect(await screen.findByText('Phone 0 · lea')).toBeTruthy();
    expect(screen.getByText('The relay refused the token')).toBeTruthy();
  });

  it('shows the first few and the rest on request', async () => {
    const many = Array.from({ length: 10 }, (_, n) => delivery(n + 1));
    console({ answers: { 'GET /admin/notifications/deliveries': { deliveries: many } } });

    tap(await screen.findByText('Show all 10'));

    expect(await screen.findByText('Phone 10')).toBeTruthy();
  });

  it('says so when nothing was sent yet', async () => {
    console({ answers: { 'GET /admin/notifications/deliveries': { deliveries: [] } } });

    expect(await screen.findByText('Nothing sent yet')).toBeTruthy();
  });
});
