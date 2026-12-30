// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import type { CrashReport } from '@kromatv/client/diagnostics';
import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keepCrash, onCrash, sendCrashes, SENDS_CRASHES } from './crash-log';

const crash = vi.fn<(report: CrashReport) => Promise<void>>();
const client = fakeClient({ diagnostics: { crash } });

const report = (message: string, capturedAt = 1): CrashReport => ({
  message,
  stack: 'at Home',
  platform: 'ios',
  capturedAt,
  build: { version: '0.1.41', commit: 'abc123' },
  device: null,
});

const send = () => sendCrashes(client, localStorage);
const sent = () => crash.mock.calls.map(([{ message }]) => message);

beforeEach(() => {
  crash.mockReset().mockResolvedValue(undefined);
  localStorage.setItem(SENDS_CRASHES, '1');
});

describe('the crash log of the phone', () => {
  it('sends each report once, the oldest first', async () => {
    keepCrash(localStorage, report('x is undefined', 1));
    keepCrash(localStorage, report('y is undefined', 2));

    await send();
    await send();

    expect(crash.mock.calls).toEqual([
      [report('x is undefined', 1)],
      [report('y is undefined', 2)],
    ]);
  });

  it('keeps nothing until the person turns it on', async () => {
    localStorage.removeItem(SENDS_CRASHES);
    keepCrash(localStorage, report('x is undefined'));
    localStorage.setItem(SENDS_CRASHES, '1');

    await send();

    expect(crash).not.toHaveBeenCalled();
  });

  it('sends nothing once the person has turned it off', async () => {
    keepCrash(localStorage, report('x is undefined'));
    localStorage.removeItem(SENDS_CRASHES);

    await send();

    expect(crash).not.toHaveBeenCalled();
  });

  it('keeps the last three', async () => {
    ['one', 'two', 'three', 'four'].forEach((message, at) =>
      keepCrash(localStorage, report(message, at)),
    );

    await send();

    expect(sent()).toEqual(['two', 'three', 'four']);
  });

  it('tries again later when the server is out of reach', async () => {
    keepCrash(localStorage, report('x is undefined'));
    crash.mockRejectedValueOnce(new TypeError('Network request failed'));

    await send();
    expect(sent()).toHaveLength(1);
    await send();

    expect(sent()).toEqual(['x is undefined', 'x is undefined']);
  });

  it('does not insist when the server refuses it', async () => {
    keepCrash(localStorage, report('x is undefined'));
    crash.mockRejectedValueOnce(new KromaApiError(404, 'no such route'));

    await send();
    await send();

    expect(crash).toHaveBeenCalledOnce();
  });

  it('starts afresh when what it kept cannot be read', async () => {
    localStorage.setItem('kroma.crashes', '{');
    keepCrash(localStorage, report('x is undefined'));

    await send();

    expect(sent()).toEqual(['x is undefined']);
  });

  it('tells who listens of each report it keeps, until they stop listening', () => {
    const listener = vi.fn();
    const stop = onCrash(listener);
    keepCrash(localStorage, report('x is undefined'));
    stop();
    keepCrash(localStorage, report('y is undefined'));

    expect(listener).toHaveBeenCalledOnce();
  });
});
