// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ unseen: 0, push: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => ({ push: app.push }) }));
vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/title-screen.fixture')).i18nStub,
);
vi.mock('#mobile/lib/notifications', () => ({ useUnseenCount: () => app.unseen }));

const { NotificationBell } = await import('./notification-bell.component');

function bell(unseen: number) {
  app.unseen = unseen;
  render(<NotificationBell />);
}

afterEach(cleanup);

describe('NotificationBell', () => {
  it('is bare with nothing new, and opens the notifications', () => {
    bell(0);

    fireEvent.click(screen.getByRole('button', { name: 'notifications.title' }));

    expect(app.push).toHaveBeenCalledExactlyOnceWith('/notifications');
    expect(screen.queryByText('0')).toBeNull();
  });

  it.each([
    [1, '1'],
    [9, '9'],
    [10, '9+'],
  ])('says %d are new as %s', (unseen, badge) => {
    bell(unseen);

    expect(screen.getByRole('button', { name: `notifications.titleNew ${unseen}` })).toBeTruthy();
    expect(screen.getByText(badge)).toBeTruthy();
  });
});
