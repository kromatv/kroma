import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../together.fixture';
import { ANA } from './call.fixture';
import { ANA_TALKS, linking, PATH } from './call-links.fixture';
import type { CallPathState } from './call-media';
import { TalkerLinks } from './talker-links';

async function hearing() {
  const setup = linking();
  const links = new TalkerLinks(setup.options);
  links.hear([ANA_TALKS]);
  await settle();
  return { links, ...setup };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('TalkerLinks', () => {
  it('keeps one connection to a talker heard twice', async () => {
    const { links, connections } = await hearing();

    links.hear([ANA_TALKS]);

    expect(connections).toHaveLength(1);
  });

  it('adds a path from a talker once its answer came', async () => {
    const { links, connections } = await hearing();

    links.heard(ANA_TALKS, { type: 'candidate', candidate: PATH });
    links.heard(ANA_TALKS, { type: 'answer', sdp: 'v=0 back' });
    await settle();

    expect(connections[0]?.paths).toEqual([PATH]);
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

describe('a connection that failed', () => {
  it('is offered again a second later, while the talker still talks', async () => {
    const { connections } = await hearing();

    connections[0]?.events?.state('failed');
    await vi.advanceTimersByTimeAsync(1_000);

    expect(connections[0]?.closed).toBe(true);
    expect(connections[1]?.offers).toBe(1);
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
