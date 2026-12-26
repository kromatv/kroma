import { recordingClient } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { connectDirect } from './connect-direct';
import { CANONICAL, clientOffering, LAN, network, OFFER, PUBLIC } from './direct.fixture';

const OUR_SERVER = { instanceId: 'srv-1', proofs: { n1: 'a1' } };

describe('connectDirect', () => {
  it('takes the route that is this server and answers its challenge', async () => {
    const { client } = clientOffering(OFFER);
    const { fetch } = network({ [LAN]: OUR_SERVER });

    const outcome = await connectDirect(client, { fetch });

    expect(outcome).toEqual({ kind: 'direct', route: LAN });
    expect(client.route.api()).toBe(LAN);
  });

  it('asks for the offer on the configured base and probes without the bearer', async () => {
    const { client, calls } = clientOffering(OFFER);
    const { fetch, seen } = network({ [LAN]: OUR_SERVER });

    await connectDirect(client, { fetch });

    expect(calls.map((call) => call.url)).toEqual([`${CANONICAL}/api/server/direct`]);
    expect(seen.map((probe) => probe.url)).toEqual([
      `${LAN}/api/health`,
      `${LAN}/api/server/direct/proof?nonce=n1`,
    ]);
    expect(seen.every((probe) => !probe.headers.has('Authorization'))).toBe(true);
  });

  it('takes the public address of the server from outside its house', async () => {
    const { client } = clientOffering({ ...OFFER, routes: [LAN, PUBLIC], sameNetwork: false });
    const { fetch } = network({ [PUBLIC]: OUR_SERVER });

    const outcome = await connectDirect(client, { fetch });

    expect(outcome).toEqual({ kind: 'direct', route: PUBLIC });
    expect(client.route.media()).toBe(PUBLIC);
  });

  it.each([
    { from: 'near by', direct: 100, usual: 20, outcome: { kind: 'direct', route: PUBLIC } },
    { from: 'far away', direct: 101, usual: 150, outcome: { kind: 'canonical', reason: 'far' } },
    { from: 'far from both', direct: 200, usual: 301, outcome: { kind: 'direct', route: PUBLIC } },
  ])(
    'measures the public address $from: $direct ms against $usual ms',
    async ({ direct, usual, outcome }) => {
      vi.useFakeTimers();
      const { client } = clientOffering({ ...OFFER, routes: [PUBLIC], sameNetwork: false });
      client.route.useDirect(PUBLIC);
      const { fetch } = network({
        [PUBLIC]: { ...OUR_SERVER, roundTripMs: direct },
        [CANONICAL]: { roundTripMs: usual },
      });

      const attempt = connectDirect(client, { fetch });
      await vi.advanceTimersByTimeAsync(5000);

      await expect(attempt).resolves.toEqual(outcome);
      expect(client.route.direct()).toBe(outcome.route);
    },
  );

  it('takes a far public address when the usual one does not answer', async () => {
    vi.useFakeTimers();
    const { client } = clientOffering({ ...OFFER, routes: [PUBLIC], sameNetwork: false });
    const { fetch } = network({ [PUBLIC]: { ...OUR_SERVER, roundTripMs: 300 } });

    const attempt = connectDirect(client, { fetch });
    await vi.advanceTimersByTimeAsync(5000);

    await expect(attempt).resolves.toEqual({ kind: 'direct', route: PUBLIC });
  });

  it('never measures an address in the house', async () => {
    vi.useFakeTimers();
    const { client } = clientOffering(OFFER);
    const { fetch, seen } = network({ [LAN]: { ...OUR_SERVER, roundTripMs: 400 } });

    const attempt = connectDirect(client, { fetch });
    await vi.advanceTimersByTimeAsync(1500);

    await expect(attempt).resolves.toEqual({ kind: 'direct', route: LAN });
    expect(seen).toHaveLength(2);
  });

  it('probes only the side it is told to', async () => {
    const { client } = clientOffering({ ...OFFER, routes: [LAN, PUBLIC] });
    const house = network({});
    const internet = network({});

    await connectDirect(client, { fetch: house.fetch, through: 'house' });
    await connectDirect(client, { fetch: internet.fetch, through: 'internet' });

    expect(house.seen.map((probe) => probe.url)).toEqual([`${LAN}/api/health`]);
    expect(internet.seen.map((probe) => probe.url)).toEqual([`${PUBLIC}/api/health`]);
  });

  it('waits longer for the internet than for the house', async () => {
    vi.useFakeTimers();
    const { client } = clientOffering({ ...OFFER, routes: [LAN, PUBLIC] });
    const { fetch } = network({ [LAN]: { hangs: true }, [PUBLIC]: { hangs: true } });
    const ended = vi.fn();

    const attempt = connectDirect(client, { fetch }).then(ended);
    await vi.advanceTimersByTimeAsync(4999);
    const early = ended.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);
    await attempt;

    expect(early).toBe(0);
    expect(ended).toHaveBeenCalledWith({ kind: 'canonical', reason: 'unreachable' });
  });

  it('never probes an address that is neither a private http one nor a public https one', async () => {
    const { client } = clientOffering({
      ...OFFER,
      routes: ['http://203.0.113.7:4040', 'https://192.168.1.2:4443', 'http://kroma.local:4040'],
    });
    const { fetch } = network({});

    const outcome = await connectDirect(client, { fetch });

    expect(outcome).toEqual({ kind: 'canonical', reason: 'no-route' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes over a host that is another server', async () => {
    const { client } = clientOffering(OFFER);
    const { fetch } = network({ [LAN]: { instanceId: 'someone-else', proofs: { n1: 'a1' } } });

    const outcome = await connectDirect(client, { fetch });

    expect(outcome).toEqual({ kind: 'canonical', reason: 'unreachable' });
    expect(client.route.direct()).toBeUndefined();
  });

  it('refuses a host that wears the server instance but cannot answer the challenge', async () => {
    const { client } = clientOffering(OFFER);
    const { fetch } = network({ [LAN]: { instanceId: 'srv-1', proofs: { n1: 'a guess' } } });

    const outcome = await connectDirect(client, { fetch });

    expect(outcome).toEqual({ kind: 'canonical', reason: 'unproven' });
    expect(client.route.direct()).toBeUndefined();
  });

  it('reads a proof of 1024 bytes, and none that is longer', async () => {
    const shortest = JSON.stringify({ answer: 'a1', pad: '' }).length;
    const kindFor = async (bytes: number) => {
      const { client } = clientOffering(OFFER);
      const { fetch } = network({ [LAN]: { ...OUR_SERVER, padding: bytes - shortest } });
      return (await connectDirect(client, { fetch })).kind;
    };

    expect(await kindFor(1024)).toBe('direct');
    expect(await kindFor(1025)).toBe('canonical');
  });

  it.each([
    ['does not answer the challenge at all', {}],
    ['answers the challenge with something else', { proofs: { n1: 'a1' }, garbles: true }],
  ])('refuses a host that %s', async (_what, host) => {
    const { client } = clientOffering(OFFER);
    const { fetch } = network({ [LAN]: { instanceId: 'srv-1', ...host } });

    const outcome = await connectDirect(client, { fetch });

    expect(outcome).toEqual({ kind: 'canonical', reason: 'unproven' });
  });

  it('takes whichever of several routes answers', async () => {
    const other = 'http://10.0.0.4:4040';
    const { client } = clientOffering({ ...OFFER, routes: [other, LAN] });
    const { fetch } = network({ [LAN]: OUR_SERVER });

    const outcome = await connectDirect(client, { fetch });

    expect(outcome).toEqual({ kind: 'direct', route: LAN });
  });

  it('gives up on a route that does not answer in time', async () => {
    vi.useFakeTimers();
    const { client } = clientOffering(OFFER);
    const { fetch } = network({ [LAN]: { hangs: true } });

    const pending = connectDirect(client, { fetch, timeoutMs: 1500 });
    await vi.advanceTimersByTimeAsync(1500);

    await expect(pending).resolves.toEqual({ kind: 'canonical', reason: 'unreachable' });
  });

  it('drops the route in use once the server offers none', async () => {
    const { client } = clientOffering({ ...OFFER, routes: [] });
    client.route.useDirect(LAN);

    const outcome = await connectDirect(client, { fetch: network({}).fetch });

    expect(outcome).toEqual({ kind: 'canonical', reason: 'no-route' });
    expect(client.route.direct()).toBeUndefined();
  });

  it('keeps the route in use when the offer cannot be asked', async () => {
    const { client } = clientOffering();
    client.route.useDirect(LAN);

    const outcome = await connectDirect(client, { fetch: network({}).fetch });

    expect(outcome).toEqual({ kind: 'unknown' });
    expect(client.route.direct()).toBe(LAN);
  });

  it('leaves a client already configured on its own network alone', async () => {
    const { client, calls } = recordingClient(undefined, { baseUrl: 'http://kroma.local:4040' });

    const outcome = await connectDirect(client, { fetch: network({}).fetch });

    expect(outcome).toEqual({ kind: 'canonical', reason: 'no-route' });
    expect(calls).toHaveLength(0);
  });

  it('probes an older offer at once and proves the route with a fresh challenge', async () => {
    const { client } = clientOffering({ ...OFFER, nonce: 'n2', answer: 'a2' });
    const { fetch, seen } = network({ [LAN]: { instanceId: 'srv-1', proofs: { n2: 'a2' } } });

    const outcome = await connectDirect(client, { fetch, routesFrom: OFFER });

    expect(outcome).toEqual({ kind: 'direct', route: LAN });
    expect(seen.at(-1)?.url).toBe(`${LAN}/api/server/direct/proof?nonce=n2`);
  });

  it('keeps the route in use when no fresh challenge can be had for an older offer', async () => {
    const { client } = clientOffering();
    client.route.useDirect(LAN);
    const { fetch } = network({ [LAN]: OUR_SERVER });

    const outcome = await connectDirect(client, { fetch, routesFrom: OFFER });

    expect(outcome).toEqual({ kind: 'unknown' });
    expect(client.route.direct()).toBe(LAN);
  });

  it('uses an offer it is handed without asking for another', async () => {
    const { client, calls } = clientOffering(OFFER);
    const { fetch } = network({ [LAN]: OUR_SERVER });

    await connectDirect(client, { fetch, offer: OFFER });

    expect(calls).toHaveLength(0);
  });
});
