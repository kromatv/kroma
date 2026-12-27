// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { onceReadable } from './once-readable';
import { appIs } from './phone-screen.fixture';

const shut = () => Promise.reject(new Error('the phone is locked'));

const shutOnce = (meanwhile: () => void = () => undefined) =>
  vi
    .fn<() => Promise<string>>()
    .mockResolvedValue('kept')
    .mockImplementationOnce(() => {
      meanwhile();
      return shut();
    });

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('a read of what the phone keeps', () => {
  it('answers what it finds, even with the app out of sight', async () => {
    appIs('hidden');

    await expect(onceReadable(() => Promise.resolve('kept'))).resolves.toBe('kept');
  });

  it('waits for the app to come on screen when the phone refuses it out of sight', async () => {
    appIs('hidden');
    const read = shutOnce();

    const answer = onceReadable(read);
    await settled();
    appIs('hidden');
    await settled();
    const triedOutOfSight = read.mock.calls.length;
    appIs('visible');

    await expect(answer).resolves.toBe('kept');
    expect(triedOutOfSight).toBe(1);
  });

  it('tries again at once when the app came on screen during the read', async () => {
    appIs('hidden');
    const read = shutOnce(() => appIs('visible'));

    await expect(onceReadable(read)).resolves.toBe('kept');
  });

  it('answers null when it fails with the app on screen', async () => {
    appIs('visible');

    await expect(onceReadable(shut)).resolves.toBeNull();
  });
});
