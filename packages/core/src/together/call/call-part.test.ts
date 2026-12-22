import { describe, expect, it, vi } from 'vitest';
import { ME, member, roomOf } from './call.fixture';
import { CallPart, type PartOn } from './call-part';

const OFF: PartOn = { mic: false, camera: false };
const TALKING: PartOn = { mic: true, camera: false };
const SEEN: PartOn = { mic: true, camera: true };

const taken = (on: PartOn, seq = 3) =>
  roomOf([{ ...member(ME), call: { peer: 'tme', ...on } }], 'playing', seq);

function part(answer = (on: PartOn) => Promise.resolve(taken(on))) {
  const put = vi.fn(answer);
  const onRefused = vi.fn();
  return { part: new CallPart({ viewer: ME, put, onRefused }), put, onRefused };
}

describe('the part of a device in a call', () => {
  it('tells the server what is on, once', async () => {
    const { part: mine, put, onRefused } = part();

    mine.tell(TALKING);
    mine.tell({ ...TALKING });
    await mine.settled();

    expect(put.mock.calls).toEqual([[TALKING]]);
    expect(onRefused).not.toHaveBeenCalled();
  });

  it('says nothing to the server about what went off again before it asked', async () => {
    const { part: mine, put } = part();

    mine.tell(TALKING);
    mine.tell(OFF);
    await mine.settled();

    expect(put).not.toHaveBeenCalled();
  });

  it('tells the newest of what changed while the server answered', async () => {
    const { part: mine, put } = part();

    mine.tell(TALKING);
    await Promise.resolve();
    mine.tell(OFF);
    mine.tell(SEEN);
    await mine.settled();

    expect(put.mock.calls).toEqual([[TALKING], [SEEN]]);
  });

  it('says that a room full of cameras took the voice alone', async () => {
    const { part: mine, onRefused } = part(() => Promise.resolve(taken(TALKING)));

    mine.tell(SEEN);
    await mine.settled();

    expect(onRefused.mock.calls).toEqual([[TALKING, { full: true }]]);
  });

  it('goes back to what the server last took when it does not answer', async () => {
    const { part: mine, put, onRefused } = part();
    mine.tell(TALKING);
    await mine.settled();
    put.mockRejectedValueOnce(new Error('offline'));

    mine.tell(SEEN);
    await mine.settled();
    mine.tell(SEEN);
    await mine.settled();

    expect(onRefused.mock.calls).toEqual([[TALKING, { full: false }]]);
    expect(put.mock.calls).toEqual([[TALKING], [SEEN], [SEEN]]);
  });

  it('knows a room older than its last answer', async () => {
    const { part: mine } = part();
    const before = mine.answeredBy(taken(OFF, 9));

    mine.tell(TALKING);
    await mine.settled();

    expect(before).toBe(false);
    expect(mine.answeredBy(taken(OFF, 2))).toBe(false);
    expect(mine.answeredBy(taken(OFF, 3))).toBe(true);
  });

  it('tells the server afresh once it forgot its part', async () => {
    const { part: mine, put } = part();
    mine.tell(TALKING);
    await mine.settled();

    mine.forget();
    const known = mine.answeredBy(taken(OFF, 9));
    mine.tell(TALKING);
    await mine.settled();

    expect(known).toBe(false);
    expect(put).toHaveBeenCalledTimes(2);
  });
});
