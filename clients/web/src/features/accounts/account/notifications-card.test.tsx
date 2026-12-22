// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { showPage } from '../accounts-stage.fixture';
import { NotificationsCard } from './notifications-card.component';

const EMPTY = 'Nothing sent yet';

const DELIVERY = {
  id: 'd1',
  device: 'Firefox on Linux',
  transport: 'webpush',
  status: 'sent',
  createdAt: 1_796_000_000,
};

function serve(deliveries: Promise<object[]>) {
  vi.stubGlobal('fetch', async (url: string) =>
    new URL(url).pathname === '/api/notifications/deliveries'
      ? Response.json({ deliveries: await deliveries })
      : new Response(null, { status: 404 }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the last pushes sent to the devices of an account', () => {
  it('are listed with the device each one was for', async () => {
    serve(Promise.resolve([DELIVERY]));

    await showPage(<NotificationsCard />);

    expect(await screen.findByText(/Firefox on Linux/)).toBeTruthy();
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  it('leave a note when nothing was sent', async () => {
    serve(Promise.resolve([]));

    await showPage(<NotificationsCard />);

    expect(await screen.findByText(EMPTY)).toBeTruthy();
  });

  it('are not said to be none when the server refuses, but why', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ error: 'The disk is full' }, { status: 500 }),
    );

    await showPage(<NotificationsCard />);

    expect(await screen.findAllByText('The disk is full')).not.toHaveLength(0);
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  it('are not said to be none while the server has not answered', async () => {
    serve(new Promise(() => undefined));

    await showPage(<NotificationsCard />);

    expect(screen.getByText('Recent pushes')).toBeTruthy();
    expect(screen.queryByText(EMPTY)).toBeNull();
  });
});
