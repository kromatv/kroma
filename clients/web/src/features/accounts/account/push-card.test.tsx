// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import type { PushBlocker } from '@kromatv/client/notifications';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingAnswer, press } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from '../accounts-stage.fixture';
import { PushCard } from './push-card.component';

const PUSH = 'Push on this device';

interface Device {
  blocker: PushBlocker | null;
  subscribed: boolean;
}

const device = vi.hoisted((): Device => ({ blocker: null, subscribed: false }));
const setSubscribed = vi.hoisted(() => vi.fn());
const test = vi.fn();

vi.mock('#web/features/accounts/account/use-device-push.hook', () => ({
  useDevicePush: () => ({ ...device, setSubscribed }),
}));

const show = (state: Partial<Device> = {}) => {
  Object.assign(device, { blocker: null, subscribed: false }, state);
  return showPage(<PushCard />, { client: { notifications: { push: { test } } } });
};

const disabled = (role: string) => screen.getByRole(role).getAttribute('aria-disabled') === 'true';

beforeEach(() => {
  setSubscribed.mockResolvedValue(undefined);
  test.mockResolvedValue({ delivered: 1 });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('the switch', () => {
  it.each([true, false])('turns a device whose pushes are %s to the other', async (subscribed) => {
    await show({ subscribed });

    await press(PUSH, 'switch');

    expect(setSubscribed).toHaveBeenCalledExactlyOnceWith(!subscribed);
  });

  it('takes no second press while the first one is under way', async () => {
    const answer = pendingAnswer<void>();
    setSubscribed.mockReturnValue(answer.promise);
    await show();

    await press(PUSH, 'switch');
    const held = disabled('switch');
    await act(async () => answer.answer());

    expect(held).toBe(true);
    expect(disabled('switch')).toBe(false);
  });

  it.each([
    ['denied', 'Notifications are blocked for this site.'],
    ['offline', 'Could not enable push notifications.'],
  ])('says what went wrong when it fails with %s, until the next try', async (reason, said) => {
    setSubscribed.mockRejectedValueOnce(new Error(reason));
    await show();

    await press(PUSH, 'switch');

    expect(screen.getByText(said, { exact: false })).toBeTruthy();

    await press(PUSH, 'switch');

    expect(screen.queryByText(said, { exact: false })).toBeNull();
  });

  it('gives way to the reason on a browser that cannot receive pushes', async () => {
    await show({ blocker: 'insecure', subscribed: true });

    expect(screen.getByText('Push notifications need a secure (HTTPS) connection.')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send a test' })).toBeNull();
  });
});

describe('the test push', () => {
  it('is offered once pushes are on', async () => {
    await show();

    expect(screen.queryByRole('button', { name: 'Send a test' })).toBeNull();

    cleanup();
    await show({ subscribed: true });

    expect(screen.getByRole('button', { name: 'Send a test' })).toBeTruthy();
    expect(screen.getByText('Check that a push reaches this device.')).toBeTruthy();
  });

  it.each([
    { delivered: 1, said: 'Sent. Check your notifications.' },
    { delivered: 0, said: 'Nothing was delivered.' },
  ])('says "$said" when it reached $delivered devices', async ({ delivered, said }) => {
    test.mockResolvedValue({ delivered });
    await show({ subscribed: true });

    await press('Send a test');

    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.queryByText('Check that a push reaches this device.')).toBeNull();
  });

  it.each([
    ['in its own words', new KromaApiError(500, 'broken', { error: 'No key yet' }), 'No key yet'],
    ['or that nothing went out', new TypeError('offline'), 'Nothing was delivered.'],
  ])('says why the server refused it, %s', async (_case, refusal, said) => {
    test.mockRejectedValue(refusal);
    await show({ subscribed: true });

    await press('Send a test');

    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.getByRole('button').getAttribute('aria-busy')).not.toBe('true');
  });

  it('forgets the last result when the switch is pressed', async () => {
    await show({ subscribed: true });
    await press('Send a test');

    await press(PUSH, 'switch');

    expect(screen.getByText('Check that a push reaches this device.')).toBeTruthy();
  });

  it('is busy, and holds the switch, while it is sent', async () => {
    test.mockReturnValue(pendingAnswer<{ delivered: number }>().promise);
    await show({ subscribed: true });

    await press('Send a test');

    expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true');
    expect(disabled('switch')).toBe(true);
  });
});
