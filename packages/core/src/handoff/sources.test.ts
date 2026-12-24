// The two ways of finding a television, and the record that travels between
// them. What matters here: a record survives the round trip, a record this build
// does not understand is skipped rather than shown half-empty, and neither
// source blanks its list over one dropped answer.

import { type HandoffDevice, HandoffHandle } from '@kromatv/client/handoff';
import { fakeClient } from '@kromatv/client/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beaconTxt,
  type LanService,
  lanSource,
  parseBeaconTxt,
  serverSource,
  watchLanBeacons,
} from './sources';

const RECORD = {
  state: 'waiting' as const,
  server: 'srv-1',
  handle: 'a1b2c3',
  name: 'Salon',
  platform: 'tvOS',
  check: 'K7QM',
  proof: 'deadbeef',
};

function serverRows(n: number): HandoffDevice[] {
  return Array.from({ length: n }, (_, i) => ({
    handle: HandoffHandle.parse(`h${i}`),
    name: `TV ${i}`,
    platform: 'tvOS',
    check: 'K7QMR',
    confirmRequired: false,
  }));
}

async function tick(ms = 0) {
  await vi.advanceTimersByTimeAsync(ms);
}

describe('the published record', () => {
  it('survives the round trip', () => {
    expect(parseBeaconTxt(beaconTxt(RECORD))).toEqual(RECORD);
  });

  it('is refused when it is not a record this build understands', () => {
    // A future version, and one from before there were versions.
    expect(parseBeaconTxt({ ...beaconTxt(RECORD), v: '2' })).toBeNull();
    expect(parseBeaconTxt({ handle: 'a1b2c3', check: 'K7QM', proof: 'x' })).toBeNull();
  });

  it('is refused when it is missing what identifies or authorizes it', () => {
    for (const key of ['handle', 'check', 'proof']) {
      const txt = { ...beaconTxt(RECORD), [key]: '' };
      expect(parseBeaconTxt(txt), key).toBeNull();
    }
  });

  it('reads a signed-in television back, and refuses one with no receiver', () => {
    const ready = beaconTxt({ state: 'ready', name: 'Salon', platform: 'tvOS', receiver: 'r1' });
    expect(parseBeaconTxt(ready)).toEqual({
      state: 'ready',
      name: 'Salon',
      platform: 'tvOS',
      receiver: 'r1',
    });
    expect(parseBeaconTxt({ ...ready, receiver: '' })).toBeNull();
  });

  it('refuses a record whose state is one this build has no meaning for', () => {
    expect(parseBeaconTxt({ ...beaconTxt(RECORD), state: 'dozing' })).toBeNull();
    expect(parseBeaconTxt({ v: '1', name: 'Salon' })).toBeNull();
  });

  it('refuses a record too long to be an honest one', () => {
    // Anything on the link can publish one of these. An unbounded name reaches
    // a picker row; an unbounded handle reaches the server.
    expect(parseBeaconTxt({ ...beaconTxt(RECORD), name: 'x'.repeat(200) })).toBeNull();
    expect(parseBeaconTxt({ ...beaconTxt(RECORD), handle: 'x'.repeat(200) })).toBeNull();
    expect(parseBeaconTxt({ ...beaconTxt(RECORD), proof: 'x'.repeat(200) })).toBeNull();
    expect(parseBeaconTxt({ ...beaconTxt(RECORD), check: 'x'.repeat(50) })).toBeNull();
  });

  it('strips what a name could otherwise forge in someone else s picker', () => {
    const forged = parseBeaconTxt({
      ...beaconTxt(RECORD),
      name: '  Le Salon\nAdministrateur\u007f  ',
      platform: 'tv\u0007OS',
    });
    expect(forged?.name).toBe('Le SalonAdministrateur');
    expect(forged?.platform).toBe('tvOS');
  });

  it('tolerates a television that said nothing about itself', () => {
    const txt = { ...beaconTxt(RECORD), name: '', platform: '' };
    expect(parseBeaconTxt(txt)).toEqual({ ...RECORD, name: '', platform: '' });
  });
});

describe('the server source', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('lists what the server can see, and keeps looking', async () => {
    const devices = vi.fn(async () => serverRows(1));
    const client = fakeClient({ handoff: { devices } });
    const seen: unknown[][] = [];
    const stop = serverSource(client).start((rows) => seen.push(rows));

    await tick();
    expect(seen[0]).toEqual([{ ...serverRows(1)[0], via: 'server' }]);

    devices.mockResolvedValue(serverRows(2));
    await tick(3000);
    expect(seen.at(-1)).toHaveLength(2);
    stop();
  });

  it('keeps the last good list when a poll does not answer, and recovers', async () => {
    const devices = vi.fn(async () => serverRows(1));
    const client = fakeClient({ handoff: { devices } });
    const seen: unknown[][] = [];
    const stop = serverSource(client).start((rows) => seen.push(rows));
    await tick();

    devices.mockRejectedValue(new Error('offline'));
    await tick(3000);
    expect(seen).toHaveLength(1);

    devices.mockResolvedValue(serverRows(3));
    await tick(3000);
    expect(seen.at(-1)).toHaveLength(3);
    stop();
  });

  it('stops looking once the picker closes', async () => {
    const devices = vi.fn(async () => serverRows(1));
    const client = fakeClient({ handoff: { devices } });
    const stop = serverSource(client).start(() => undefined);
    await tick();
    stop();

    await tick(30_000);
    expect(devices).toHaveBeenCalledTimes(1);
  });

  it('publishes nothing from a poll that landed after the picker closed', async () => {
    let release: ((rows: HandoffDevice[]) => void) | undefined;
    const devices = vi.fn(
      () =>
        new Promise<HandoffDevice[]>((resolve) => {
          release = resolve;
        }),
    );
    const client = fakeClient({ handoff: { devices } });
    const seen: unknown[][] = [];
    const stop = serverSource(client).start((rows) => seen.push(rows));

    stop();
    release?.(serverRows(1));
    await tick();
    expect(seen).toEqual([]);
  });

  it('schedules nothing more when a poll in flight fails after the close', async () => {
    let reject: ((cause: Error) => void) | undefined;
    const devices = vi.fn(
      () =>
        new Promise<HandoffDevice[]>((_resolve, r) => {
          reject = r;
        }),
    );
    const client = fakeClient({ handoff: { devices } });
    const stop = serverSource(client).start(() => undefined);

    stop();
    reject?.(new Error('offline'));
    await tick(60_000);
    expect(devices).toHaveBeenCalledTimes(1);
  });
});

function controllableBridge(services: LanService[]) {
  let publish: ((found: LanService[]) => void) | undefined;
  const stop = vi.fn();
  const browse = vi.fn((onFound: (found: LanService[]) => void) => {
    publish = onFound;
    onFound(services);
    return stop;
  });
  return { bridge: { browse }, stop, push: (next: LanService[]) => publish?.(next) };
}

describe('the link source', () => {
  it('turns records it heard into rows that carry their proof', () => {
    const { bridge } = controllableBridge([{ name: 'Salon', txt: beaconTxt(RECORD) }]);
    const seen: unknown[][] = [];
    lanSource(bridge).start((rows) => seen.push(rows));

    expect(seen[0]).toEqual([
      {
        handle: 'a1b2c3',
        name: 'Salon',
        platform: 'tvOS',
        check: 'K7QM',
        confirmRequired: false,
        via: 'lan',
        proof: 'deadbeef',
        server: 'srv-1',
      },
    ]);
  });

  it('skips a record it cannot read rather than showing half of one', () => {
    const { bridge } = controllableBridge([
      { name: 'Salon', txt: beaconTxt(RECORD) },
      { name: 'Mystery', txt: { v: '99', handle: 'x' } },
      { name: 'Empty', txt: {} },
    ]);
    const seen: unknown[][] = [];
    lanSource(bridge).start((rows) => seen.push(rows));
    expect(seen[0]).toHaveLength(1);
  });

  it('falls back to the name the network published it under', () => {
    const { bridge } = controllableBridge([
      { name: 'Salon de Max', txt: { ...beaconTxt(RECORD), name: '' } },
    ]);
    const seen: Array<Array<{ name: string }>> = [];
    lanSource(bridge).start((rows) => seen.push(rows));
    expect(seen[0]?.[0]?.name).toBe('Salon de Max');
  });

  it('reports again every time the link changes', () => {
    const { bridge, push } = controllableBridge([]);
    const seen: unknown[][] = [];
    lanSource(bridge).start((rows) => seen.push(rows));
    push([{ name: 'Salon', txt: beaconTxt(RECORD) }]);

    expect(seen).toHaveLength(2);
    expect(seen[1]).toHaveLength(1);
  });

  it('hands the browse s stop back', () => {
    const { bridge, stop } = controllableBridge([]);
    lanSource(bridge).start(() => undefined)();
    expect(stop).toHaveBeenCalled();
  });

  it('is inert on a device that can publish but not browse', () => {
    const seen: unknown[][] = [];
    const stop = lanSource({ publish: () => () => undefined }).start((rows) => seen.push(rows));
    expect(seen).toEqual([]);
    expect(() => stop()).not.toThrow();
  });
});

function fixedBridge(services: LanService[]) {
  return {
    browse(onFound: (found: LanService[]) => void) {
      onFound(services);
      return () => undefined;
    },
  };
}

describe('watching the link', () => {
  it('splits what it heard by what can be done with it', () => {
    const bridge = fixedBridge([
      { name: 'Salon', txt: beaconTxt(RECORD) },
      {
        name: 'Chambre',
        txt: beaconTxt({ state: 'ready', name: 'Chambre', platform: 'Tizen', receiver: 'r1' }),
      },
    ]);
    const seen: Array<{ pairable: unknown[]; receivers: unknown[] }> = [];
    watchLanBeacons(bridge, (b) => seen.push(b));

    const last = seen.at(-1);
    expect(last?.pairable).toHaveLength(1);
    expect(last?.receivers).toEqual([{ receiverId: 'r1', name: 'Chambre', platform: 'Tizen' }]);
  });

  it('leaves the check to the server on a television it only heard, whatever the record says', () => {
    // The record is published in the clear by anything on the wire, so a key
    // about the confirmation either way would be a key an attacker writes.
    // There is no such key: the grant is what asks the server, and the server
    // refuses one that wants a check without it.
    const bridge = fixedBridge([
      { name: 'Salon', txt: { ...beaconTxt(RECORD), confirmRequired: 'true' } },
    ]);
    const seen: Array<{ pairable: Array<{ confirmRequired: boolean }> }> = [];
    watchLanBeacons(bridge, (b) => seen.push(b));

    expect(seen.at(-1)?.pairable[0]?.confirmRequired).toBe(false);
  });

  it('falls back to the published name for a signed-in television too', () => {
    const bridge = fixedBridge([
      {
        name: 'Salon de Max',
        txt: beaconTxt({ state: 'ready', name: '', platform: 'tvOS', receiver: 'r1' }),
      },
    ]);
    const seen: Array<{ receivers: Array<{ name: string }> }> = [];
    watchLanBeacons(bridge, (b) => seen.push(b));
    expect(seen.at(-1)?.receivers[0]?.name).toBe('Salon de Max');
  });

  it('is inert on a device that cannot browse', () => {
    const seen: unknown[] = [];
    const stop = watchLanBeacons({}, (b) => seen.push(b));
    expect(seen).toEqual([]);
    expect(() => stop()).not.toThrow();
  });
});
