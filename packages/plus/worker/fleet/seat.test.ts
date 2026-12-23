import { afterEach, describe, expect, it, vi } from 'vitest';
import { holder } from '../names/test-support';
import { addRelay, NOW, party, RELAY, RELAY_ADDRESS, VECTORS } from '../test-support';
import { relayStore } from './relay-store';

const GENEVA = { latitude: '46.20', longitude: '6.14' };
const AMERICAN = { name: 'nyc-1', key: VECTORS.relay.public, ip: '203.0.113.4', place: 'us-east' };
const POSTS = [
  { id: 'de', address: RELAY_ADDRESS },
  { id: 'us-east', address: 'nyc-1.relay.test:443' },
];
const TEN_MINUTES = 600;
const FULL_LINE = (TEN_MINUTES * 1_000_000_000) / 8;

afterEach(() => {
  vi.useRealTimers();
});

/** A server in Geneva, relays in Germany and in America, what it says and what it is told. */
async function between() {
  const held = await holder();
  const { plus, server } = held;
  plus.edge.cf = GENEVA;
  await addRelay(plus.db, AMERICAN);
  const say = async (times: Record<string, number>, from = server) => {
    const response = await plus.ask(from, { act: 'times', times });
    return { status: response.status, body: await response.json() };
  };
  const pass = async (from = server) => (await plus.ask(from, { act: 'pass' })).json();
  const placeWith = async (times: Record<string, number>) => {
    await say(times);
    return (await pass()).licence.place.at;
  };
  return { ...held, say, pass, placeWith };
}

describe('the relays a server measures', () => {
  it('are one in each place, once there is more than one place', async () => {
    const { plus, pass } = await between();

    const two = await pass();
    await plus.db
      .prepare("UPDATE relays SET leaving_at = ? WHERE place = 'us-east'")
      .bind(NOW)
      .run();
    const one = await pass();

    expect(two.relay.measure).toEqual({ to: 'https://plus.kroma.tv/v1/server', posts: POSTS });
    expect(one.relay).not.toHaveProperty('measure');
  });

  it('are the fastest it measured, however near another one looks', async () => {
    const { say, pass } = await between();
    const guessed = await pass();

    const said = await say({ de: 140, 'us-east': 40, moon: 1 });
    const measured = await pass();

    expect(guessed.licence.place.at).toBe('de');
    expect(said).toEqual({ status: 200, body: { noted: true } });
    expect(measured.licence.place.at).toBe('us-east');
  });

  it.each([
    [{ de: 50, 'us-east': 31 }, 'de'],
    [{ de: 50, 'us-east': 29 }, 'us-east'],
    [{ de: 9000 }, 'de'],
    [{ 'us-east': 9000 }, 'us-east'],
  ])('with %o are in %s: it moves for a clear gain alone', async (times, place) => {
    const { pass, placeWith } = await between();
    await pass();

    expect(await placeWith(times)).toBe(place);
  });

  it('are in the next place while the fastest has no room, unless that is far', async () => {
    const { plus, pass, placeWith } = await between();
    await pass();
    vi.setSystemTime((NOW + TEN_MINUTES) * 1000);
    const relays = relayStore(plus.db);
    await relays.heard(RELAY, FULL_LINE, NOW + TEN_MINUTES);
    await relays.heard(AMERICAN.name, 0, NOW + TEN_MINUTES);

    expect(await placeWith({ de: 10, 'us-east': 90 })).toBe('de');
    expect(await placeWith({ de: 10, 'us-east': 40 })).toBe('us-east');
  });

  it('are measured again by the next server of the licence', async () => {
    const { plus, say, pass, server } = await between();
    const next = await party();
    await say({ de: 140, 'us-east': 40 });
    const { key } = await (await plus.ask(server, { act: 'release' })).json();

    await plus.ask(next, { act: 'activate', key });

    expect((await pass(next)).licence.place.at).toBe('de');
  });

  it('are not said by a server without a licence, or in numbers that make no sense', async () => {
    const { say } = await between();

    const stranger = await say({ de: 10 }, await party());
    const senseless = await say({ de: -1 });

    expect(stranger.body).toEqual({ relay: null, licence: null });
    expect(senseless.status).toBe(401);
  });
});
