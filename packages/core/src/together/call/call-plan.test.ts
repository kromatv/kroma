import { describe, expect, it } from 'vitest';
import { ANA, ME, member, peer, roomOf } from './call.fixture';
import { talksElsewhere, voicesFor } from './call-plan';

describe('voicesFor', () => {
  it('lists the device of each other member whose microphone is on', () => {
    const held = roomOf([member(ME, 'tme'), member(ANA, 'tana')]);

    expect(voicesFor(held, ME)).toEqual([peer(ANA, 'tana')]);
  });

  it('lists nobody for someone not in the room', () => {
    expect(voicesFor(roomOf([member(ANA, 'tana')]), ME)).toEqual([]);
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
