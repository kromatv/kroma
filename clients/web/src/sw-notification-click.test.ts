import { describe, expect, it, vi } from 'vitest';
import { load } from '#web/sw.fixture';

const clickEvent = (over: Record<string, unknown> = {}) => {
  const close = vi.fn();
  return {
    event: {
      action: undefined,
      notification: { close, data: { link: '/movies/ab12', actions: [] } },
      ...over,
    },
    close,
  };
};

const approve = { id: 'approve', kind: 'api', href: '/api/requests/r1/approve', method: 'POST' };
const watch = { id: 'watch', kind: 'link', href: '/movies/ab12' };

function press(action: string, actions: object[]) {
  return clickEvent({
    action,
    notification: { close: vi.fn(), data: { id: 'n1', link: '/requests', actions } },
  }).event;
}

function takingTab() {
  const posted: unknown[] = [];
  return {
    url: 'https://kroma.test/library',
    posted,
    postMessage: (message: unknown, ports: MessagePort[]) => {
      posted.push(message);
      ports[0]?.postMessage('taken');
    },
  };
}

describe('notificationclick', () => {
  it('opens the linked page and dismisses the notification', async () => {
    const sw = load();
    const { event, close } = clickEvent();
    await sw.fire('notificationclick', event);

    expect(close).toHaveBeenCalled();
    expect(sw.opened).toEqual(['https://kroma.test/movies/ab12']);
  });

  it('reuses a tab that is already open on this origin', async () => {
    const sw = load([{ url: 'https://kroma.test/library' }]);
    await sw.fire('notificationclick', clickEvent().event);

    expect(sw.opened).toEqual([]);
    expect(sw.focused).toBe(1);
    expect(sw.navigated).toEqual(['https://kroma.test/movies/ab12']);
  });

  it('ignores a tab on another origin', async () => {
    const sw = load([{ url: 'https://elsewhere.test/' }]);
    await sw.fire('notificationclick', clickEvent().event);
    expect(sw.opened).toEqual(['https://kroma.test/movies/ab12']);
    expect(sw.focused).toBe(0);
  });

  it('still focuses a tab that cannot be navigated', async () => {
    // Some browsers reject navigate().
    const sw = load([
      {
        url: 'https://kroma.test/library',
        navigate: async () => {
          throw new Error('not supported');
        },
      },
    ]);
    await sw.fire('notificationclick', clickEvent().event);
    expect(sw.focused).toBe(1);
    expect(sw.opened).toEqual([]);
  });

  it('hands an api press to the open tab and leaves it where it is', async () => {
    const tab = takingTab();
    const sw = load([tab]);
    await sw.fire('notificationclick', press('approve', [approve]));

    expect(tab.posted).toEqual([{ type: 'kroma.notification.press', id: 'n1', action: 'approve' }]);
    expect(sw.fetches).toEqual([]);
    expect(sw.focused).toBe(0);
    expect(sw.navigated).toEqual([]);
    expect(sw.opened).toEqual([]);
  });

  it('brings the tab forward for a link press it handed over', async () => {
    const tab = takingTab();
    const sw = load([tab]);
    await sw.fire('notificationclick', press('watch', [watch]));

    expect(tab.posted).toHaveLength(1);
    expect(sw.focused).toBe(1);
    expect(sw.navigated).toEqual([]);
  });

  it('opens the app with the press in its address when no tab is open', async () => {
    const sw = load();
    await sw.fire('notificationclick', press('approve', [approve]));

    expect(sw.fetches).toEqual([]);
    expect(sw.opened).toEqual(['https://kroma.test/requests#press=n1/approve']);
  });

  it('opens a link press at its own destination', async () => {
    const sw = load();
    await sw.fire('notificationclick', press('watch', [watch]));

    expect(sw.opened).toEqual(['https://kroma.test/movies/ab12#press=n1/watch']);
  });

  it('moves a tab that never takes the press to the address that carries it', async () => {
    vi.useFakeTimers();
    const tab = { url: 'https://kroma.test/library', postMessage: () => undefined };
    const sw = load([tab]);

    const done = sw.fire('notificationclick', press('approve', [approve]));
    await vi.advanceTimersByTimeAsync(1500);
    await done;

    expect(sw.focused).toBe(1);
    expect(sw.navigated).toEqual(['https://kroma.test/requests#press=n1/approve']);
  });

  it('keeps a press away from another origin', async () => {
    const sw = load();
    await sw.fire(
      'notificationclick',
      press('watch', [{ id: 'watch', kind: 'link', href: 'https://elsewhere.test/steal' }]),
    );

    expect(sw.opened).toEqual(['https://kroma.test/#press=n1/watch']);
  });

  it('opens the app without a press for a push that named no row', async () => {
    const sw = load();
    const { event } = clickEvent({
      action: 'approve',
      notification: { close: vi.fn(), data: { link: '/requests', actions: [approve] } },
    });
    await sw.fire('notificationclick', event);

    expect(sw.opened).toEqual(['https://kroma.test/requests']);
  });

  it('falls back to this origin when the link points at another one', async () => {
    const sw = load();
    const { event } = clickEvent({
      notification: { close: vi.fn(), data: { link: 'https://elsewhere.test/', actions: [] } },
    });
    await sw.fire('notificationclick', event);

    expect(sw.opened).toEqual(['https://kroma.test']);
  });

  it('falls back to the root when a notification carries no link at all', async () => {
    const sw = load();
    const { event } = clickEvent({ notification: { close: vi.fn(), data: undefined } });
    await sw.fire('notificationclick', event);
    expect(sw.opened).toEqual(['https://kroma.test/']);
  });
});
