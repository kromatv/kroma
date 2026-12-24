// @vitest-environment jsdom

import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { press, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { DirectRouteLine } from './direct-route-line.component';
import { VersionStamp } from './version-stamp.component';

const direct = vi.hoisted(() => {
  const route: { current: string | null } = { current: null };
  return { route };
});
const copyText = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>());

vi.mock('#web/shared/lib/connection/direct-connection', () => ({
  useDirectRoute: () => ({ route: direct.route.current }),
}));
vi.mock('#web/shared/lib/device/copy-text', () => ({ copyText }));

const CLIENT = { version: '0.1.39', build: 348, commit: 'abc1234', dirty: false };
const HEALTH = { status: 'ok', ffprobe: true, libraries: 1, items: 2, shows: 1 };
const OLDER = { ...HEALTH, version: '0.1.38', build: 340, commit: 'def5678' };
const SAME = { ...HEALTH, version: '0.1.39', build: 348, commit: 'abc1234' };

async function show(health: object) {
  vi.stubGlobal('fetch', async () => Response.json(health));
  await showOnStage(
    <>
      <VersionStamp client={CLIENT} />
      <DirectRouteLine />
    </>,
    { runtime: createWebTestRuntime({}) },
  );
  await act(() => new Promise((settle) => setTimeout(settle, 20)));
}

beforeEach(() => {
  direct.route.current = null;
  copyText.mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the version under the sidebar', () => {
  it('is one line when the server runs the same build', async () => {
    await show(SAME);

    expect(screen.getByText('v0.1.39 · build 348')).toBeTruthy();
    expect(screen.queryByText('Server')).toBeNull();
  });

  it('is one line for each side when the builds differ', async () => {
    await show(OLDER);

    expect(screen.getByText('Client')).toBeTruthy();
    expect(screen.getByText('v0.1.39 · build 348')).toBeTruthy();
    expect(screen.getByText('Server')).toBeTruthy();
    expect(screen.getByText('v0.1.38 · build 340')).toBeTruthy();
  });

  it('reads both sides aloud, and what pressing it does', async () => {
    await show(OLDER);

    expect(
      screen.getByRole('button', {
        name: 'Client v0.1.39 · build 348, Server v0.1.38 · build 340, Copy the version for a bug report',
      }),
    ).toBeTruthy();
  });

  it('names the direct route while one is in use', async () => {
    direct.route.current = 'https://192.168.1.9:4040';

    await show(SAME);

    expect(screen.getByText(/^Direct connection \(/)).toBeTruthy();
  });

  it('says nothing of a route when there is none', async () => {
    await show(SAME);

    expect(screen.queryByText(/^Direct connection/)).toBeNull();
  });
});

describe('copying it for a bug report', () => {
  it('copies both builds and says so for a moment', async () => {
    await show(OLDER);
    vi.useFakeTimers();

    await press(/Copy the version/);

    expect(copyText).toHaveBeenCalledWith(
      'KROMA client 0.1.39.348 (abc1234)\nKROMA server 0.1.38.340 (def5678)',
    );
    expect(screen.getByTitle('Copied')).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(1200));
    expect(screen.getByTitle('Copy the version for a bug report')).toBeTruthy();
  });

  it('says when the browser refuses', async () => {
    copyText.mockResolvedValue(false);
    await show(SAME);

    await press(/Copy the version/);

    expect(screen.getByTitle('The browser refused the copy')).toBeTruthy();
  });
});
