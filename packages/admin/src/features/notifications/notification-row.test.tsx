// @vitest-environment jsdom

import { Notification } from '@kromatv/client/notifications';
import { I18nProvider } from '@kromatv/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationRow } from '#admin/features/notifications/notification-row.component';

afterEach(cleanup);

const watch = { id: 'watch', label: 'Watch', kind: 'link', href: '/shows/s1', verb: 'watch' };
const approve = { id: 'approve', label: 'Approve', kind: 'api', href: '/api/requests/r1/approve' };

const row = (over: object = {}) =>
  Notification.parse({
    id: 'n1',
    category: 'media',
    event: 'media.episode',
    title: 'New episodes',
    body: 'Shogun, 3 episodes',
    link: '/shows/s1',
    read: false,
    createdAt: 1_000,
    ...over,
  });

type RowProps = ComponentProps<typeof NotificationRow>;

function show(over: object = {}, props: Partial<RowProps> = {}) {
  const does = { onOpen: vi.fn(), onPlay: vi.fn(), onAnswer: vi.fn(() => Promise.resolve()) };
  render(
    <I18nProvider locale="en">
      <NotificationRow
        row={row(over)}
        src={null}
        elapsed={(at) => `${at} ms ago`}
        {...does}
        {...props}
      />
    </I18nProvider>,
  );
  return does;
}

const names = () =>
  screen
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);

describe('what a row says', () => {
  it('leads with its news, then what kind it is and when it came', () => {
    show();

    expect(screen.getByText('Shogun, 3 episodes')).toBeTruthy();
    expect(screen.getByText('New episodes · 1000 ms ago')).toBeTruthy();
    expect(names()).toEqual(['Shogun, 3 episodes · New episodes · 1000 ms ago · Unread']);
  });

  it('explains the news of the server under its title', () => {
    show({ event: 'custom', title: 'Down on Sunday', body: 'For half an hour.', read: true });

    expect(screen.getByText('For half an hour.')).toBeTruthy();
    expect(names()).toEqual(['Down on Sunday · For half an hour. · 1000 ms ago']);
  });

  it('says how often it repeated, and over how long', () => {
    show({ count: 3, updatedAt: 9_000 });

    expect(screen.getByText('New episodes · 9000 ms ago · 3 times')).toBeTruthy();
    expect(screen.getByText('From 1000 ms ago to 9000 ms ago')).toBeTruthy();
  });

  it.each([
    ['Settled', {}],
    ['Settled by Ana', { resolvedBy: { id: 'u2', name: 'Ana' } }],
  ])('says "%s" in place of its buttons', (said, by) => {
    show({ resolved: true, ...by });

    expect(screen.getByText(said)).toBeTruthy();
  });
});

describe('what a row does', () => {
  it('opens on a press', () => {
    const { onOpen } = show();

    fireEvent.click(screen.getByRole('button', { name: /^Shogun/ }));

    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('plays the title it announces without opening it', () => {
    const { onOpen, onPlay } = show({ actions: [watch] });

    fireEvent.click(screen.getByRole('button', { name: 'Watch · Shogun, 3 episodes' }));

    expect(onPlay).toHaveBeenCalledExactlyOnceWith({ kind: 'show', id: 's1' });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('hands over the answer pressed', () => {
    const { onAnswer } = show({ actions: [approve] });

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(onAnswer).toHaveBeenCalledExactlyOnceWith('approve');
  });

  it('offers nothing but its own control once archived', () => {
    show(
      { actions: [watch, approve] },
      { archived: true, control: <button type="button">Back</button> },
    );

    expect(names()).toEqual([expect.stringMatching(/^Shogun/), 'Back']);
  });

  it('is the anchor the shell draws around its card', () => {
    show({}, { opener: (card) => <a href="/shows/s1">{card}</a> });

    const opener = screen.getByText('Shogun, 3 episodes').closest('a');

    expect(opener?.getAttribute('href')).toBe('/shows/s1');
  });
});
