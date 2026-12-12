// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { RequestId } from '@kromatv/client/requests';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AdminTarget } from '#admin/admin-platform';
import { answeringClient, ConsoleStage } from '#admin/console.fixture';
import { RequestDetailScreen } from '#admin/request-detail.component';
import { mediaRequest, ONE_PENDING } from '#admin/requests.fixture';

afterEach(cleanup);

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

const MODERATOR = User.parse({
  id: 'u0',
  email: 'owner@example.test',
  username: 'maxime',
  permissions: ['requests.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

function detail(requests = [mediaRequest({})]) {
  const heard: string[] = [];
  const opened: AdminTarget[] = [];
  const client = answeringClient(
    {
      'GET /requests': { requests, counts: ONE_PENDING },
      'POST /requests/r-1/approve': mediaRequest({ status: 'approved' }),
      'POST /requests/r-1/deny': mediaRequest({ status: 'denied' }),
      'DELETE /requests/r-1': {},
    },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client} user={MODERATOR} opened={opened}>
      <KitProvider config={KEYBOARD}>
        <RequestDetailScreen id={RequestId.parse('r-1')} />
      </KitProvider>
    </ConsoleStage>,
  );
  return { heard, opened };
}

function press(name: string) {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name }));
}

describe('a request on a phone', () => {
  beforeEach(() => {
    windowWidth(390);
  });

  it('shows who asked for the title', async () => {
    detail();

    expect(await screen.findByText('Dune: Part Two')).toBeTruthy();
    expect(screen.getAllByText('lea').length).toBeGreaterThan(0);
  });

  it('approves it', async () => {
    const { heard } = detail();
    await screen.findByText('Dune: Part Two');

    press('Approve');

    await waitFor(() => expect(heard).toContain('POST /requests/r-1/approve'));
  });

  it('denies it with the reason given', async () => {
    const { heard } = detail();
    await screen.findByText('Dune: Part Two');
    press('Deny');
    fireEvent.change(await screen.findByPlaceholderText('Reason (optional)'), {
      target: { value: 'Already on the shelf' },
    });

    press('Confirm denial');

    await waitFor(() => expect(heard).toContain('POST /requests/r-1/deny'));
  });

  it('deletes it and goes back to the queue', async () => {
    const { opened } = detail();
    await screen.findByText('Dune: Part Two');

    press('Delete');

    await waitFor(() =>
      expect(opened).toEqual([{ to: '/admin/monitoring', search: { tab: 'requests' } }]),
    );
  });

  it('says so when the server no longer holds it', async () => {
    detail([]);

    expect(await screen.findByText('This request no longer exists.')).toBeTruthy();
  });
});
