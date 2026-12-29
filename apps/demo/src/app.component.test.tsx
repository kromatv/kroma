import { loadSession } from '@kromatv/client/accounts';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '#demo/app.component';

const USER = {
  id: 'u-demo',
  email: 'owner@demo.invalid',
  username: 'KROMA Demo',
  permissions: ['playback'],
  createdAt: '2026-12-23T00:00:00Z',
  hasPin: false,
};
const MINUTE = 60_000;

interface Demo {
  isOpen?: boolean;
  isWatchOnly?: boolean;
  isDown?: boolean;
}

function door({ isOpen = false, isWatchOnly = false, isDown = false }: Demo = {}) {
  const answers: Record<string, unknown> = {
    here: { isOpen, isWatchOnly },
    enter: { isWatchOnly, session: { accessToken: 'token', user: USER } },
    leave: { isOpen: false },
  };
  const asked = vi.fn(async (path: string) =>
    isDown
      ? Response.json({}, { status: 500 })
      : Response.json(answers[path.replace('/_demo/', '')]),
  );
  vi.stubGlobal('fetch', asked);
  return {
    asked: () => asked.mock.calls.map(([path]) => path),
    close: () => {
      answers.here = { isOpen: false, isWatchOnly };
    },
  };
}

function open(address: string) {
  history.replaceState(null, '', address);
  render(<App />);
}

const flushEffects = () => render(null);
const frame = async (title: string) => {
  const shown = await screen.findByTitle(title);
  flushEffects();
  return shown.getAttribute('src');
};
const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

beforeEach(() => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('the doors', () => {
  it('lead to the three apps, and start nothing by themselves', () => {
    const demo = door();

    open('/');

    const ways = screen.getAllByRole('listitem').map((one) => one.querySelector('a')?.pathname);
    expect(ways).toEqual(['/tv', '/web', '/admin']);
    expect(demo.asked()).toEqual([]);
  });
});

describe('a visit', () => {
  it('gets a server, signs in to it and shows the page of the address', async () => {
    const demo = door();

    open('/admin/users?page=2');

    expect(await frame('Admin')).toBe('/admin/users?page=2');
    expect(demo.asked()).toEqual(['/_demo/here', '/_demo/enter']);
    expect(loadSession()).toMatchObject({ accessToken: 'token', serverUrl: location.origin });
  });

  it('goes on with the server and the session it had', async () => {
    const first = door();
    open('/web');
    await frame('Web');
    const again = door({ isOpen: true });

    open('/tv');

    expect(await frame('TV')).toBe('/tv/');
    expect(first.asked()).toContain('/_demo/enter');
    expect(again.asked()).toEqual(['/_demo/here']);
  });

  it('marks the app that is shown', async () => {
    door();

    open('/admin');
    await frame('Admin');

    const current = screen.getAllByRole('link', { current: 'page' });
    expect(current.map((one) => one.textContent)).toEqual(['Admin']);
  });

  it('gets a new server when the visitor starts again', async () => {
    const demo = door();
    open('/admin');
    await frame('Admin');

    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));

    expect(await frame('Admin')).toBe('/admin');
    expect(demo.asked().slice(-2)).toEqual(['/_demo/leave', '/_demo/enter']);
  });

  it('shows the TV app alone when films can only be watched', async () => {
    door({ isWatchOnly: true });

    open('/admin');

    expect(await frame('TV')).toBe('/tv/');
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('All the demo servers are in use');
  });

  it('says that it could not start, and tries again', async () => {
    door({ isDown: true });
    open('/web');
    await heading('The demo did not start');
    door();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await frame('Web')).toBe('/');
  });
});

describe('the end of a visit', () => {
  it('is told once the server is gone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const demo = door();
    open('/web');
    await frame('Web');
    demo.close();

    await act(() => vi.advanceTimersByTimeAsync(MINUTE));

    expect(await heading('This demo is over')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start a new demo' }));
    await waitFor(() => expect(screen.getByTitle('Web')).toBeTruthy());
  });

  it('comes when the visitor does nothing, for nobody says that they are there', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const demo = door();
    open('/web');
    await frame('Web');

    await act(() => vi.advanceTimersByTimeAsync(20 * MINUTE));

    expect(demo.asked().filter((path) => path === '/_demo/here').length).toBeLessThan(7);
  });

  it('is said to the server when the page closes', async () => {
    const beacon = vi.fn(() => true);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { sendBeacon: beacon }));
    door();
    open('/web');
    await frame('Web');

    await waitFor(() => {
      dispatchEvent(new Event('pagehide'));
      expect(beacon).toHaveBeenCalledExactlyOnceWith('/_demo/closed');
    });
  });
});
