import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OUR_SERVER, settle, watch } from './direct-connection.fixture';
import type { LanPermission } from './direct-watch';
import { LAN, OFFER, PUBLIC } from './direct.fixture';

const MINUTE = 60_000;

const allowing = (permission: LanPermission) => () => Promise.resolve(permission);

beforeEach(() => {
  vi.useFakeTimers();
});

describe('startDirectConnection', () => {
  it('takes the direct route as soon as someone is signed in', async () => {
    const { client, connection, onChange } = watch();

    connection.setSignedIn(true);
    await settle();

    expect(client.route.direct()).toBe(LAN);
    expect(onChange).toHaveBeenLastCalledWith({ route: LAN, askable: false });
  });

  it('does not probe while the browser has yet to be asked, and offers to ask', async () => {
    const { client, connection, lan } = watch(OFFER, { permission: allowing('prompt') });

    connection.setSignedIn(true);
    await settle();

    expect(lan.fetch).not.toHaveBeenCalled();
    expect(client.route.direct()).toBeUndefined();
    expect(connection.state()).toEqual({ route: undefined, askable: true });
  });

  it('offers nothing to a browser the server does not place on its network', async () => {
    const { connection } = watch(
      { ...OFFER, sameNetwork: false },
      { permission: allowing('prompt') },
    );

    connection.setSignedIn(true);
    await settle();

    expect(connection.state().askable).toBe(false);
  });

  it('sends a browser into the house only when the server places it there', async () => {
    const away = watch({ ...OFFER, sameNetwork: false }, { permission: allowing('granted') });
    const home = watch(OFFER, { permission: allowing('granted') });

    away.connection.setSignedIn(true);
    home.connection.setSignedIn(true);
    await settle();

    expect(away.lan.fetch).not.toHaveBeenCalled();
    expect(home.client.route.direct()).toBe(LAN);
  });

  it('sends an app into the house wherever the server places it', async () => {
    const { client, connection } = watch({ ...OFFER, sameNetwork: false });

    connection.setSignedIn(true);
    await settle();

    expect(client.route.direct()).toBe(LAN);
  });

  it('takes the route when the person asks for it', async () => {
    const { client, connection } = watch(OFFER, { permission: allowing('prompt') });
    connection.setSignedIn(true);
    await settle();

    const outcome = await connection.connectNow();

    expect(outcome).toEqual({ kind: 'direct', route: LAN });
    expect(client.route.direct()).toBe(LAN);
    expect(connection.state().askable).toBe(false);
  });

  it('has nothing to try before an offer came in', async () => {
    const { connection } = watch();

    await expect(connection.connectNow()).resolves.toEqual({ kind: 'unknown' });
  });

  it('never probes where the permission was refused, and leaves any route it had', async () => {
    const { client, connection, lan } = watch(OFFER, { permission: allowing('denied') });
    client.route.useDirect(LAN);

    connection.setSignedIn(true);
    await settle();

    expect(lan.fetch).not.toHaveBeenCalled();
    expect(client.route.direct()).toBeUndefined();
    expect(connection.state().askable).toBe(false);
  });

  it('takes the public address where the browser may not reach the house, and still offers to ask', async () => {
    const { client, connection, lan } = watch(
      { ...OFFER, routes: [LAN, PUBLIC] },
      { permission: allowing('prompt'), hosts: { [PUBLIC]: OUR_SERVER } },
    );

    connection.setSignedIn(true);
    await settle();

    expect(client.route.direct()).toBe(PUBLIC);
    expect(connection.state()).toEqual({ route: PUBLIC, askable: true });
    expect(lan.seen.some((probe) => probe.url.startsWith(LAN))).toBe(false);
  });

  it('moves from the public address into the house when the person asks', async () => {
    const { client, connection } = watch(
      { ...OFFER, routes: [LAN, PUBLIC] },
      { permission: allowing('prompt'), hosts: { [LAN]: OUR_SERVER, [PUBLIC]: OUR_SERVER } },
    );
    connection.setSignedIn(true);
    await settle();

    const outcome = await connection.connectNow();

    expect(outcome).toEqual({ kind: 'direct', route: LAN });
    expect(client.route.direct()).toBe(LAN);
  });

  it('drops the route and stops asking once signed out', async () => {
    const { client, connection, offersAsked } = watch(OFFER, { hosts: {} });
    connection.setSignedIn(true);
    await settle();
    client.route.useDirect(LAN);

    connection.setSignedIn(false);
    await vi.advanceTimersByTimeAsync(30 * MINUTE);

    expect(client.route.direct()).toBeUndefined();
    expect(offersAsked()).toBe(1);
  });

  it('forgets the offer with the person who signed out', async () => {
    const { connection, onChange } = watch(OFFER, { permission: allowing('prompt') });
    connection.setSignedIn(true);
    await settle();

    connection.setSignedIn(false);

    expect(onChange).toHaveBeenLastCalledWith({ route: undefined, askable: false });
    await expect(connection.connectNow()).resolves.toEqual({ kind: 'unknown' });
  });

  it('drops an offer that arrives after the sign-out', async () => {
    const { client, connection, lan } = watch();

    connection.setSignedIn(true);
    connection.setSignedIn(false);
    await settle();

    expect(lan.fetch).not.toHaveBeenCalled();
    expect(client.route.direct()).toBeUndefined();
  });

  it('still offers to ask after an attempt that reached nothing', async () => {
    const { connection } = watch(OFFER, { permission: allowing('prompt'), hosts: {} });
    connection.setSignedIn(true);
    await settle();

    const outcome = await connection.connectNow();

    expect(outcome).toEqual({ kind: 'canonical', reason: 'unreachable' });
    expect(connection.state().askable).toBe(true);
  });

  it('offers nothing where no route of the offer is inside the house', async () => {
    const { connection } = watch(
      { ...OFFER, routes: [PUBLIC] },
      { permission: allowing('prompt'), hosts: {} },
    );

    connection.setSignedIn(true);
    await settle();

    expect(connection.state().askable).toBe(false);
  });

  it('has nothing to try once stopped, whatever was offered before', async () => {
    const { connection } = watch(OFFER, { permission: allowing('prompt') });
    connection.setSignedIn(true);
    await settle();

    connection.stop();

    await expect(connection.connectNow()).resolves.toEqual({ kind: 'unknown' });
  });

  it('keeps the route for a caller that asked to be told nothing', async () => {
    const { client, connection } = watch(OFFER, { onChange: undefined });

    connection.setSignedIn(true);
    await settle();

    expect(client.route.direct()).toBe(LAN);
  });

  it('says nothing more once stopped', async () => {
    const { client, connection, onChange } = watch();
    connection.stop();

    client.route.useDirect(LAN);

    expect(onChange).not.toHaveBeenCalled();
  });
});
