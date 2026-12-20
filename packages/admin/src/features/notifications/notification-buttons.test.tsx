// @vitest-environment jsdom

import { NotificationAction } from '@kromatv/client/notifications';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NotificationButtons } from '#admin/features/notifications/notification-buttons.component';

afterEach(cleanup);

const ACTIONS = [
  {
    id: 'approve',
    label: 'Approve',
    kind: 'api',
    href: '/api/requests/r1/approve',
    style: 'primary',
  },
  { id: 'deny', label: 'Deny', kind: 'api', href: '/api/requests/r1/deny', style: 'danger' },
  { id: 'watch', label: 'Watch', kind: 'link', href: '/movies/ab12' },
].map((action) => NotificationAction.parse(action));

function buttons(onPress: (action: string) => Promise<void>, actions = ACTIONS) {
  render(<NotificationButtons actions={actions} inset={82} onPress={onPress} />);
}

it('draws one button per action, in the order the server sent them', () => {
  buttons(() => Promise.resolve());

  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Approve',
    'Deny',
    'Watch',
  ]);
});

it('draws nothing for a row with no buttons left', () => {
  buttons(() => Promise.resolve(), []);

  expect(screen.queryAllByRole('button')).toEqual([]);
});

it('hands the shell the pressed button', () => {
  const onPress = vi.fn(() => Promise.resolve());
  buttons(onPress);

  fireEvent.click(screen.getByRole('button', { name: 'Deny' }));

  expect(onPress).toHaveBeenCalledWith('deny');
});

it('holds the other buttons while one is running, and lets them go after', async () => {
  const running: { finish?: () => void } = {};
  const onPress = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        running.finish = resolve;
      }),
  );
  buttons(onPress);

  fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
  fireEvent.click(screen.getByRole('button', { name: 'Deny' }));
  expect(onPress).toHaveBeenCalledTimes(1);

  await act(async () => running.finish?.());
  fireEvent.click(screen.getByRole('button', { name: 'Deny' }));
  expect(onPress).toHaveBeenCalledTimes(2);
});

it('makes a link button the anchor the shell gives, and hands it the press once followed', () => {
  const onPress = vi.fn(() => Promise.resolve());
  render(
    <NotificationButtons
      actions={ACTIONS}
      inset={82}
      link={(href, onFollow) => <a href={href} onClick={onFollow} aria-label="Watch" />}
      onPress={onPress}
    />,
  );

  const watch = screen.getByText('Watch').closest('a');
  fireEvent.click(screen.getByText('Watch'));

  expect(watch?.getAttribute('href')).toBe('/movies/ab12');
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Approve', 'Deny']);
  expect(onPress).toHaveBeenCalledWith('watch');
});
