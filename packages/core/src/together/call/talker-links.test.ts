import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../together.fixture';
import { ANA } from './call.fixture';
import { ANA_TALKS, linking, PATH } from './call-links.fixture';
import type { CallPathState } from './call-media';
import { LISTENER_STAYS_MS, stayingOpen } from './staying-open';
import { TalkerLinks } from './talker-links';

const FACE = { id: 'ana' };

async function hearing() {
  const setup = linking();
  const links = new TalkerLinks(setup.options);
  links.hear([ANA_TALKS]);
  await settle();
  return { links, ...setup };
}

async function carrying(sdp = stayingOpen('v=0 back')) {
  const setup = await hearing();
  setup.links.heard(ANA_TALKS, { type: 'answer', sdp });
  await settle();
  setup.connections[0]?.events?.state('up');
  setup.connections[0]?.events?.face(FACE);
  return setup;
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('TalkerLinks', () => {
  it('keeps one connection to a talker heard twice', async () => {
    const { links, connections } = await hearing();

    links.hear([ANA_TALKS]);

    expect(connections).toHaveLength(1);
  });

  it('adds a path from a talker once its answer came, and takes no offer from it', async () => {
    const { links, connections } = await hearing();

    links.heard(ANA_TALKS, { type: 'offer', sdp: 'v=0 stray' });
    links.heard(ANA_TALKS, { type: 'candidate', candidate: PATH });
    links.heard(ANA_TALKS, { type: 'answer', sdp: 'v=0 back' });
    await settle();

    expect(connections.map(({ paths }) => paths)).toEqual([[PATH]]);
  });

  it('passes over a late message from someone it no longer hears', async () => {
    const { links, connections } = await hearing();
    links.hear([]);

    const late = () => {
      links.heard(ANA_TALKS, { type: 'answer', sdp: 'v=0 back' });
      links.heard(ANA_TALKS, { type: 'candidate', candidate: PATH });
      connections[0]?.events?.state('failed');
    };

    expect(late).not.toThrow();
    expect(connections).toHaveLength(1);
  });

  it('shows the face a talker sends, and none once they stop', async () => {
    const { links, connections, onFace } = await hearing();

    connections[0]?.events?.face({ id: 'ana' });
    links.hear([]);

    expect(onFace.mock.calls).toEqual([
      [ANA, { id: 'ana' }],
      [ANA, null],
    ]);
  });
});

describe('a talker who went quiet', () => {
  it('is heard and seen again on the connection they had', async () => {
    const { links, connections, onFace } = await carrying();

    links.hear([]);
    links.hear([ANA_TALKS]);
    await vi.advanceTimersByTimeAsync(LISTENER_STAYS_MS);

    expect(connections.map(({ closed }) => closed)).toEqual([false]);
    expect(onFace.mock.calls).toEqual([
      [ANA, FACE],
      [ANA, null],
      [ANA, FACE],
    ]);
  });

  it('loses the connection after a while', async () => {
    const { links, connections } = await carrying();

    links.hear([]);
    const kept = !connections[0]?.closed;
    await vi.advanceTimersByTimeAsync(LISTENER_STAYS_MS);

    expect(kept).toBe(true);
    expect(connections.map(({ closed }) => closed)).toEqual([true]);
  });

  it('gets a new connection when the one they had went down', async () => {
    const { links, connections } = await carrying();
    links.hear([]);
    connections[0]?.events?.state('broken');

    links.hear([ANA_TALKS]);
    await settle();

    expect(connections.map(({ closed }) => closed)).toEqual([true, false]);
    expect(connections[1]?.asked).toHaveLength(1);
  });

  it('gets a new connection from an older device, which hung up', async () => {
    const { links, connections } = await carrying('v=0 back');

    links.hear([]);
    links.hear([ANA_TALKS]);

    expect(connections.map(({ closed }) => closed)).toEqual([true, false]);
  });

  it('loses the connection at once when they leave the room', async () => {
    const { links, connections } = await carrying();
    links.hear([]);

    links.allow(new Set([ANA]));
    const kept = !connections[0]?.closed;
    links.allow(new Set());

    expect(kept).toBe(true);
    expect(connections[0]?.closed).toBe(true);
  });
});

describe('a connection that failed', () => {
  it('is offered again a second later, while the talker still talks', async () => {
    const { connections } = await hearing();

    connections[0]?.events?.state('failed');
    await vi.advanceTimersByTimeAsync(1_000);

    expect(connections[0]?.closed).toBe(true);
    expect(connections[1]?.asked).toHaveLength(1);
  });

  it('is offered again when the offer itself could not be made', async () => {
    const { options, connections } = linking();
    const { connect } = options.media;
    const broken = vi.fn((servers: readonly RTCIceServer[]) => {
      const connection = connect(servers);
      return { ...connection, offer: () => Promise.reject(new Error('closed')) };
    });
    const media = { ...options.media, connect: broken };

    new TalkerLinks({ ...options, media }).hear([ANA_TALKS]);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(connections).toHaveLength(2);
  });

  it('waits twice as long each time it fails again, and a second after it came up', async () => {
    const { connections } = await hearing();

    const newest = (state: CallPathState) => connections.at(-1)?.events?.state(state);
    newest('failed');
    await vi.advanceTimersByTimeAsync(1_000);
    newest('failed');
    await vi.advanceTimersByTimeAsync(1_000);
    const early = connections.length;
    await vi.advanceTimersByTimeAsync(1_000);
    newest('up');
    newest('failed');
    await vi.advanceTimersByTimeAsync(1_000);

    expect(early).toBe(2);
    expect(connections).toHaveLength(4);
  });

  it('is not offered again once the talker stopped', async () => {
    const { links, connections } = await hearing();

    connections[0]?.events?.state('failed');
    links.hear([]);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(connections).toHaveLength(1);
  });

  it('leaves alone the one that took its place', async () => {
    const { links, connections } = await hearing();
    links.hear([]);
    links.hear([ANA_TALKS]);

    connections[0]?.events?.state('failed');

    expect(connections[1]?.closed).toBe(false);
  });
});
