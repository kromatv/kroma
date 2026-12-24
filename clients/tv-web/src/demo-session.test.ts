import {
  loadAccounts,
  loadSession,
  saveServer,
  saveSession,
  UserId,
} from '@kromatv/client/accounts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_SERVER, enterDemo } from './demo-session';

const HOME_SERVER = 'https://films.example';

const VISITOR = {
  id: UserId.parse('u-demo'),
  email: 'visitor@demo.invalid',
  username: 'KROMA Demo',
  permissions: ['playback'],
  createdAt: '2026-12-23T00:00:00Z',
  hasPin: false,
};

function browserStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

function demoAnswers() {
  const answer = vi.fn(async () => Response.json({ token: 't', accessToken: 'a', user: VISITOR }));
  vi.stubGlobal('fetch', answer);
  return answer;
}

beforeEach(() => {
  vi.stubGlobal('localStorage', browserStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('enterDemo', () => {
  it('signs a browser that knows no server in to the demo', async () => {
    demoAnswers();

    const onDemo = await enterDemo();

    expect(onDemo).toBe(true);
    expect(loadSession()).toMatchObject({ accessToken: 'a', serverUrl: DEMO_SERVER });
  });

  it('keeps the visit of a browser that is on the demo already', async () => {
    saveSession({ accessToken: 'earlier', user: VISITOR, serverUrl: DEMO_SERVER });
    const answer = demoAnswers();

    const onDemo = await enterDemo();

    expect(onDemo).toBe(true);
    expect(answer).not.toHaveBeenCalled();
    expect(loadSession()?.accessToken).toBe('earlier');
  });

  it('opens the demo again for a visitor who signed out of it', async () => {
    saveServer({ url: DEMO_SERVER });
    demoAnswers();

    const onDemo = await enterDemo();

    expect(onDemo).toBe(true);
  });

  it('leaves a browser that has a server of its own on that server', async () => {
    saveServer({ url: HOME_SERVER });
    const answer = demoAnswers();

    const onDemo = await enterDemo();

    expect(onDemo).toBe(false);
    expect(answer).not.toHaveBeenCalled();
    expect(loadAccounts()).toEqual([]);
  });

  it('leaves the browser as it was when the demo cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const onDemo = await enterDemo();

    expect(onDemo).toBe(false);
    expect(loadAccounts()).toEqual([]);
  });

  it('stops waiting for a demo that does not answer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => new Promise(() => {}));

    const entering = enterDemo();
    await vi.advanceTimersByTimeAsync(5000);

    await expect(entering).resolves.toBe(false);
  });
});
