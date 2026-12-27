import { describe, expect, it, vi } from 'vitest';
import { ACCOUNT, askName, holder } from '../names/test-support';
import { addRelay, NOW, RELAY, RELAY_IP, VECTORS } from '../test-support';
import { nearest, placesOf } from './places';
import { relayStore } from './relay-store';

const AUCKLAND = { latitude: '-36.85', longitude: '174.76' };
const GENEVA = { latitude: '46.20', longitude: '6.14' };
const SYDNEY = { name: 'syd-1', key: VECTORS.relay.public, ip: '203.0.113.4', place: 'au' };
const OPEN = [
  { id: 'de', country: 'DE', city: null },
  { id: 'au', country: 'AU', city: null },
];

/** A server with a name, relays in Germany and in Australia, and what each request is answered. */
async function twoPlaces() {
  const held = await holder();
  const { plus, zone, server, host } = held;
  await addRelay(plus.db, SYDNEY);
  const ask = async (said: Record<string, unknown> = { act: 'pass' }) => {
    const { relay, licence } = await (await plus.ask(server, said)).json();
    return {
      relays: relay.relays.map(({ name }: { name: string }) => name),
      place: licence.place,
      leadsTo: zone.of(host).flatMap(({ type, content }) => (type === 'A' ? [content] : [])),
    };
  };
  await askName(plus, server, { account: ACCOUNT });
  return { ...held, ask };
}

describe('the place of the relays', () => {
  it('is the nearest to the server, which keeps the relays it leaves for an hour', async () => {
    const { plus, ask } = await twoPlaces();
    plus.edge.cf = AUCKLAND;

    const moved = await ask();
    vi.setSystemTime((NOW + 3599) * 1000);
    const leaving = await ask();
    vi.setSystemTime((NOW + 3600) * 1000);
    const settled = await ask();

    const place = { chosen: null, at: 'au', open: OPEN };
    expect(moved).toEqual({ relays: [RELAY, 'syd-1'], place, leadsTo: ['203.0.113.4'] });
    expect(leaving).toEqual(moved);
    expect(settled).toEqual({ relays: ['syd-1'], place, leadsTo: ['203.0.113.4'] });
  });

  it('is the one the owner chose, until they leave it to the service again', async () => {
    const { plus, ask } = await twoPlaces();
    plus.edge.cf = GENEVA;

    const chosen = await ask({ act: 'place', place: 'au' });
    await ask({ act: 'place', place: null });
    const back = await ask();

    expect(chosen.place).toEqual({ chosen: 'au', at: 'au', open: OPEN });
    expect(chosen.leadsTo).toEqual(['203.0.113.4']);
    expect(back).toEqual({
      relays: [RELAY, 'syd-1'],
      place: { chosen: null, at: 'de', open: OPEN },
      leadsTo: [RELAY_IP],
    });
  });

  it('is another one while no relay is there, or was ever in the one that was chosen', async () => {
    const { plus, ask } = await twoPlaces();
    vi.setSystemTime((NOW + 3600) * 1000);
    await relayStore(plus.db).heard(RELAY, 0, NOW + 3600);

    const silent = await ask({ act: 'place', place: 'au' });
    const unknown = await ask({ act: 'place', place: 'moon' });

    expect(silent.place).toEqual({ chosen: 'au', at: 'de', open: OPEN.slice(0, 1) });
    expect(silent.leadsTo).toEqual([RELAY_IP]);
    expect(unknown.place).toEqual({ chosen: 'moon', at: 'de', open: OPEN.slice(0, 1) });
  });

  it('is told to a server that is blocked, and none when no relay is in use', async () => {
    const { plus, server, id } = await twoPlaces();
    await plus.db.prepare("UPDATE licences SET hold = 'blocked' WHERE id = ?").bind(id).run();
    const blocked = await (await plus.ask(server, { act: 'pass' })).json();
    await plus.db.prepare('UPDATE licences SET hold = NULL').run();
    await plus.db.prepare('UPDATE relays SET leaving_at = ?').bind(NOW).run();

    const none = await (await plus.ask(server, { act: 'pass' })).json();

    expect(blocked.relay).toBeNull();
    expect(blocked.licence.place.at).toBe('de');
    expect(none.relay.relays).toEqual([]);
    expect(none.licence.place).toEqual({ chosen: null, at: null, open: [] });
  });
});

it('shows no place this service does not know', () => {
  expect(placesOf(['au', 'mars']).map(({ id }) => id)).toEqual(['au']);
});

describe('the nearest place', () => {
  const all = ['de', 'us-east', 'us-west', 'au', 'sg', 'jp'];

  it.each([
    ['Geneva', { latitude: 46.2, longitude: 6.1 }, 'de'],
    ['Toronto', { latitude: 43.7, longitude: -79.4 }, 'us-east'],
    ['Honolulu', { latitude: 21.3, longitude: -157.9 }, 'us-west'],
    ['Auckland', { latitude: -36.9, longitude: 174.8 }, 'au'],
    ['Hong Kong', { latitude: 22.3, longitude: 114.2 }, 'sg'],
    ['Taipei', { latitude: 25, longitude: 121.6 }, 'jp'],
  ])('to %s is found around the globe', (_, from, place) => {
    expect(nearest(all, from)).toBe(place);
  });

  it('is the first when nobody knows where the server is', () => {
    expect(nearest(all, null)).toBe('de');
  });
});
