import { loadAccounts, loadSession, saveSession, UserId } from '@kromatv/client/accounts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enterDemo } from './demo-session';

const DEMO_SERVER = 'https://demo.example';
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
  vi.stubGlobal('location', new URL(DEMO_SERVER));
});

describe('enterDemo', () => {
  it('signs a new visitor in to the demo', async () => {
    demoAnswers();

    await enterDemo();

    expect(loadSession()).toMatchObject({ accessToken: 'a', serverUrl: DEMO_SERVER });
  });

  it('keeps the visit of a browser that is on the demo already', async () => {
    saveSession({ accessToken: 'earlier', user: VISITOR, serverUrl: DEMO_SERVER });
    const answer = demoAnswers();

    await enterDemo();

    expect(answer).not.toHaveBeenCalled();
    expect(loadSession()?.accessToken).toBe('earlier');
  });

  it('takes a browser that was on a server of its own to the demo', async () => {
    saveSession({ accessToken: 'home', user: VISITOR, serverUrl: HOME_SERVER });
    demoAnswers();

    await enterDemo();

    expect(loadSession()).toMatchObject({ accessToken: 'a', serverUrl: DEMO_SERVER });
  });

  it('leaves the browser as it was when the demo cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await enterDemo();

    expect(loadAccounts()).toEqual([]);
  });

  it('stops waiting for a demo that does not answer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => new Promise(() => {}));

    const entering = enterDemo();
    await vi.advanceTimersByTimeAsync(5000);

    await expect(entering).resolves.toBeUndefined();
    expect(loadSession()).toBeNull();
  });
});
