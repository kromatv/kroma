import type { Peer } from '@kromatv/client/together';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../together.fixture';
import { ANA, FakeCamera, FakeVoice, ME, peer } from './call.fixture';
import { ANA_LISTENS, linking, PATH } from './call-links.fixture';
import { ListenerLinks } from './listener-links';
import { TALKER_STAYS_MS } from './staying-open';

const VOICE = { voice: new FakeVoice(), camera: null };
const LEO_LISTENS = peer(ME, 'lleo');

async function sendingTo(...listeners: Peer[]) {
  const setup = linking();
  const links = new ListenerLinks(setup.options);
  links.allow(new Set([ANA, ME]));
  links.send(VOICE);
  for (const listener of listeners) {
    links.heard(listener, { type: 'offer', sdp: `v=0 ${listener.peer}` });
  }
  await settle();
  return { links, ...setup };
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('ListenerLinks', () => {
  it('answers a listener with what it sends, adds its paths and takes no answer from it', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS);

    links.heard(ANA_LISTENS, { type: 'candidate', candidate: PATH });
    links.heard(ANA_LISTENS, { type: 'answer', sdp: 'v=0 stray' });
    await settle();

    expect(connections[0]?.sent).toEqual([VOICE]);
    expect(connections[0]?.paths).toEqual([PATH]);
    expect(connections[0]?.accepted).toEqual([]);
  });

  it('answers nobody while it sends nothing', async () => {
    const { options, connections } = linking();
    const links = new ListenerLinks(options);
    links.allow(new Set([ANA]));

    links.heard(ANA_LISTENS, { type: 'offer', sdp: 'v=0 ana' });
    await settle();

    expect(connections).toHaveLength(0);
  });

  it('never answers someone who is not in the room', async () => {
    const { links, connections } = await sendingTo();
    links.allow(new Set([ME]));

    links.heard(ANA_LISTENS, { type: 'offer', sdp: 'v=0 ana' });
    await settle();

    expect(connections).toHaveLength(0);
  });

  it('hangs up on whoever leaves the room, and on nobody else', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS, LEO_LISTENS);

    links.allow(new Set([ME]));

    expect(connections.map(({ closed }) => closed)).toEqual([true, false]);
  });

  it('changes what a listener gets on the connection it has', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS);
    const both = { ...VOICE, camera: new FakeCamera() };

    links.send(both);

    expect(connections).toHaveLength(1);
    expect(connections[0]?.sent.at(-1)).toBe(both);
  });

  it('sends nothing at once when it goes quiet, on connections it keeps for a while', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS);

    links.send(null);
    const kept = !connections[0]?.closed;
    await vi.advanceTimersByTimeAsync(TALKER_STAYS_MS);

    expect(connections[0]?.sent.at(-1)).toEqual({ voice: null, camera: null });
    expect(kept).toBe(true);
    expect(connections[0]?.closed).toBe(true);
  });

  it('sends again on the connections it kept', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS);
    links.send(null);

    links.send(VOICE);
    await vi.advanceTimersByTimeAsync(TALKER_STAYS_MS);

    expect(connections).toHaveLength(1);
    expect(connections[0]?.sent.at(-1)).toBe(VOICE);
    expect(connections[0]?.closed).toBe(false);
  });

  it('hangs up on everyone at once when closed, and answers nobody after', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS, LEO_LISTENS);

    links.close();
    links.heard(ANA_LISTENS, { type: 'offer', sdp: 'v=0 again' });
    await settle();

    expect(connections.map(({ closed }) => closed)).toEqual([true, true]);
  });

  it('starts over with a listener that offers again', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS);

    links.heard(ANA_LISTENS, { type: 'offer', sdp: 'v=0 again' });
    await settle();

    expect(connections.map(({ closed }) => closed)).toEqual([true, false]);
  });

  it('lets go of a connection that failed', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS);

    connections[0]?.events?.state('failed');
    links.heard(ANA_LISTENS, { type: 'candidate', candidate: PATH });
    await settle();

    expect(connections[0]?.closed).toBe(true);
    expect(connections[0]?.paths).toEqual([]);
  });

  it('lets go once of a connection that fails after its listener left', async () => {
    const { links, connections } = await sendingTo(ANA_LISTENS);
    links.allow(new Set([ME]));

    const fails = () => connections[0]?.events?.state('failed');

    expect(fails).not.toThrow();
    expect(connections[0]?.closed).toBe(true);
  });
});

describe('the share of each listener', () => {
  const crowd = Array.from({ length: 6 }, (_, at) => peer(ANA, `l${at}`));

  it('is the best picture for one, and an even part of the upload for six', async () => {
    const alone = await sendingTo(ANA_LISTENS);
    const crowded = await sendingTo(...crowd);

    expect(alone.connections[0]?.limits.at(-1)).toBe(600_000);
    expect(crowded.connections.map(({ limits }) => limits.at(-1))).toEqual(
      Array.from({ length: 6 }, () => 400_000),
    );
  });

  it('grows again once others leave', async () => {
    const { links, connections } = await sendingTo(...crowd, LEO_LISTENS);

    links.allow(new Set([ME]));

    expect(connections.at(-1)?.limits.at(-1)).toBe(600_000);
  });
});
