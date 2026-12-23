import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle, watch } from './direct-connection.fixture';
import { OFFER } from './direct.fixture';

const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('when startDirectConnection asks the server again', () => {
  it('asks nothing before a sign-in', async () => {
    const { offersAsked } = watch();

    await vi.advanceTimersByTimeAsync(10 * MINUTE);

    expect(offersAsked()).toBe(0);
  });

  it('asks again every few minutes while on the configured base', async () => {
    const { connection, offersAsked } = watch(OFFER, { hosts: {} });
    connection.setSignedIn(true);
    await settle();

    await vi.advanceTimersByTimeAsync(5 * MINUTE);

    expect(offersAsked()).toBe(2);
  });

  it('stops asking while the direct route holds, and starts again once it is dropped', async () => {
    const { client, connection, offersAsked } = watch();
    connection.setSignedIn(true);
    await settle();

    await vi.advanceTimersByTimeAsync(20 * MINUTE);
    const whileDirect = offersAsked();
    client.route.drop();
    await vi.advanceTimersByTimeAsync(5 * MINUTE);

    expect(whileDirect).toBe(1);
    expect(offersAsked()).toBe(2);
  });

  it('asks again on coming back after a while, and not after a glance away', async () => {
    const { connection, offersAsked } = watch(OFFER, { hosts: {} });
    connection.setSignedIn(true);
    await settle();

    connection.setForeground(false);
    await vi.advanceTimersByTimeAsync(10_000);
    connection.setForeground(true);
    await settle();
    const afterAGlance = offersAsked();
    connection.setForeground(false);
    await vi.advanceTimersByTimeAsync(MINUTE);
    connection.setForeground(true);
    await settle();

    expect(afterAGlance).toBe(1);
    expect(offersAsked()).toBe(2);
  });

  it('asks again when told the network is back, once at a time', async () => {
    const { connection, offersAsked } = watch(OFFER, { hosts: {} });
    connection.setSignedIn(true);
    await settle();

    connection.recheck();
    connection.recheck();
    await settle();

    expect(offersAsked()).toBe(2);
  });

  it('stops for good', async () => {
    const { connection, offersAsked } = watch(OFFER, { hosts: {} });
    connection.setSignedIn(true);
    await settle();

    connection.stop();
    connection.recheck();
    await vi.advanceTimersByTimeAsync(30 * MINUTE);

    expect(offersAsked()).toBe(1);
  });

  it('asks once however often it is told someone is signed in', async () => {
    const { connection, offersAsked } = watch(OFFER, { hosts: {} });

    connection.setSignedIn(true);
    connection.setSignedIn(true);
    await settle();
    connection.setSignedIn(true);
    await settle();

    expect(offersAsked()).toBe(1);
  });

  it('counts the time away from the moment the app first left', async () => {
    let now = 0;
    const { connection, offersAsked } = watch(OFFER, { hosts: {}, now: () => now, awayMs: 1000 });
    connection.setSignedIn(true);
    await settle();

    connection.setForeground(false);
    now = 900;
    connection.setForeground(false);
    now = 1000;
    connection.setForeground(true);
    await settle();

    expect(offersAsked()).toBe(2);
  });

  it('waits as long as it is told between two asks', async () => {
    const { connection, offersAsked } = watch(OFFER, { hosts: {}, recheckMs: 1000 });
    connection.setSignedIn(true);
    await settle();

    await vi.advanceTimersByTimeAsync(2000);

    expect(offersAsked()).toBe(3);
  });
});
