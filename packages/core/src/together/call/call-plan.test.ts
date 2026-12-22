import { UserId } from '@kromatv/client/accounts';
import { describe, expect, it } from 'vitest';
import { ANA, ME, member, peer, roomOf, seen } from './call.fixture';
import { audienceFor, camerasFull, hearsHere, talkersFor, talksElsewhere } from './call-plan';

describe('talkersFor', () => {
  it('lists the device of each other member whose microphone is on', () => {
    const held = roomOf([member(ME, 'tme'), member(ANA, 'tana')]);

    expect(talkersFor(held, ME)).toEqual([peer(ANA, 'tana')]);
  });

  it('lists the device of a member whose camera alone is on', () => {
    const held = roomOf([member(ME), seen(ANA, 'tana')]);

    expect(talkersFor(held, ME)).toEqual([peer(ANA, 'tana')]);
  });

  it('lists nobody for someone not in the room', () => {
    expect(talkersFor(roomOf([member(ANA, 'tana')]), ME)).toEqual([]);
  });
});

describe('audienceFor', () => {
  it('is everyone in the room but the viewer', () => {
    expect(audienceFor(roomOf([member(ME), member(ANA)]), ME)).toEqual(new Set([ANA]));
  });
});

const others = (count: number) =>
  Array.from({ length: count }, (_, at) => seen(UserId.parse(`u-${at}`)));

describe('camerasFull', () => {
  it('is true once four others show their face', () => {
    const answers = [3, 4].map((count) => camerasFull(roomOf(others(count)), ME));

    expect(answers).toEqual([false, true]);
  });

  it('leaves out the viewer s own camera', () => {
    expect(camerasFull(roomOf([seen(ME), ...others(3)]), ME)).toBe(false);
  });
});

describe('talksElsewhere', () => {
  it('is true only while the viewer s part names another device', () => {
    const elsewhere = roomOf([member(ME, 'tphone')]);
    const here = roomOf([member(ME, 'tweb')]);
    const none = roomOf([member(ME)]);

    const answers = [elsewhere, here, none].map((held) => talksElsewhere(held, ME, 'tweb'));

    expect(answers).toEqual([true, false, false]);
  });
});

describe('hearsHere', () => {
  it('is false only while the viewer s microphone is on elsewhere', () => {
    const elsewhere = roomOf([member(ME, 'tphone')]);
    const here = roomOf([member(ME, 'ttv')]);
    const seenElsewhere = roomOf([seen(ME, 'tphone')]);
    const none = roomOf([member(ME)]);

    const answers = [elsewhere, here, seenElsewhere, none].map((held) =>
      hearsHere(held, ME, 'ttv'),
    );

    expect(answers).toEqual([false, true, true, true]);
  });
});
