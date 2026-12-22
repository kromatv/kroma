import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../together.fixture';
import { ANA, FakeVoice } from './call.fixture';
import { CallLinks } from './call-links';
import { ANA_LISTENS, ANA_TALKS, linking, PATH, setupFrame } from './call-links.fixture';

const OFFER = { type: 'offer', sdp: 'v=0 ana' };

function links() {
  const setup = linking();
  const all = new CallLinks(setup.options);
  all.allow(new Set([ANA]));
  return { all, ...setup };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CallLinks', () => {
  it('sends a connection s offer first, then all its paths at once', async () => {
    const { all, connections, sent, pending } = links();
    all.hear([ANA_TALKS]);
    await settle();
    connections[0]?.events?.path(PATH);
    connections[0]?.events?.path(PATH);
    await settle();
    const before = sent.length;

    pending.shift()?.();
    await settle();

    expect(before).toBe(1);
    expect(sent.map(({ signal }) => signal.type)).toEqual(['offer', 'candidate', 'candidate']);
  });

  it('takes an answer to its own offer, and an offer to its talking name', async () => {
    const { all, connections } = links();
    all.hear([ANA_TALKS]);
    all.send({ voice: new FakeVoice(), camera: null });
    await settle();

    all.heard(setupFrame(ANA_TALKS, 'lme', { type: 'answer', sdp: 'v=0 back' }));
    all.heard(setupFrame(ANA_LISTENS, 'tme', OFFER));
    await settle();

    expect(connections[0]?.accepted).toEqual(['v=0 back']);
    expect(connections[1]?.answered).toEqual(['v=0 ana']);
  });

  it('passes over a message for a name this device does not have', async () => {
    const { all, connections } = links();
    all.send({ voice: new FakeVoice(), camera: null });

    all.heard(setupFrame(ANA_LISTENS, 'tother', OFFER));
    await settle();

    expect(connections).toHaveLength(0);
  });

  it('hangs up on everyone once closed', async () => {
    const { all, connections } = links();
    all.hear([ANA_TALKS]);
    all.send({ voice: new FakeVoice(), camera: null });
    all.heard(setupFrame(ANA_LISTENS, 'tme', OFFER));
    await settle();

    all.close();

    expect(connections.map(({ closed }) => closed)).toEqual([true, true]);
  });
});
