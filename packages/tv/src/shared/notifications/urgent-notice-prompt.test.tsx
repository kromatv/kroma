// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import { Notification } from '@kromatv/client/notifications';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UrgentNotices } from './urgent-notices';
import { UrgentNoticePrompt } from './urgent-notice-prompt.component';
import { UrgentNoticesProvider } from './use-urgent-notices.hook';

const seen = vi.hoisted(() => ({ toast: vi.fn() }));

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useT: () => (key: string) => key,
}));

vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast: seen.toast,
  Dialog: {
    Root: (props: {
      title: string;
      description: string;
      onClose: () => void;
      children: ReactNode;
    }) => (
      <section>
        <h2>{props.title}</h2>
        <p>{props.description}</p>
        <button type="button" onClick={props.onClose}>
          back
        </button>
        {props.children}
      </section>
    ),
    Footer: ({ children }: { children: ReactNode }) => <footer>{children}</footer>,
    Actions: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const INVITE = Notification.parse({
  id: 'n1',
  category: 'media',
  event: 'tv.kroma.together/room.invite',
  title: 'Ana invites you to watch Dune',
  body: 'They are 42 minutes in.',
  read: false,
  createdAt: 1,
  interruption: 'time_sensitive',
  actions: [
    { id: 'join', label: 'Join', kind: 'link', href: '/movies/ab12', style: 'primary' },
    { id: 'later', label: 'Not now', kind: 'api', href: '/api/together/rooms/r1/decline' },
  ],
});

function notices(row: Notification | null, press: UrgentNotices['press']): UrgentNotices {
  return {
    subscribe: () => () => undefined,
    current: () => row,
    dismiss: vi.fn(),
    press: vi.fn(press),
    attach: () => () => undefined,
  };
}

function prompt(held: UrgentNotices | null) {
  render(
    <UrgentNoticesProvider value={held}>
      <UrgentNoticePrompt />
    </UrgentNoticesProvider>,
  );
}

describe('the urgent notice on a television', () => {
  it('shows nothing outside an app root or while nothing is urgent', () => {
    prompt(null);
    prompt(notices(null, async () => undefined));

    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('says what happened and offers the buttons the server sent, in its order', () => {
    prompt(notices(INVITE, async () => undefined));

    expect(screen.getByRole('heading').textContent).toBe('Ana invites you to watch Dune');
    expect(screen.getByText('They are 42 minutes in.')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'back',
      'Join',
      'Not now',
    ]);
  });

  it('presses the button chosen', async () => {
    const held = notices(INVITE, async () => undefined);
    prompt(held);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    });

    expect(held.press).toHaveBeenCalledWith('later');
    expect(seen.toast).not.toHaveBeenCalled();
  });

  it('says why the server refused the press', async () => {
    const refused = new KromaApiError(409, 'gone', { error: 'The room ended.' });
    prompt(notices(INVITE, () => Promise.reject(refused)));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    });

    expect(seen.toast).toHaveBeenCalledWith({ message: 'The room ended.', icon: 'alert-triangle' });
  });

  it('is put away with Back', () => {
    const held = notices(INVITE, async () => undefined);
    prompt(held);

    fireEvent.click(screen.getByRole('button', { name: 'back' }));

    expect(held.dismiss).toHaveBeenCalledOnce();
  });
});
