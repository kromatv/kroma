import { describe, expect, it } from 'vitest';
import { type ActivityChange, onTv, pictured } from './activity.fixture';
import { sameMoment } from './same-moment';

const AT = 1_000_000;
const TEN_SECONDS_ON = AT + 10_000;

const same = (from: ActivityChange, to: ActivityChange, now = TEN_SECONDS_ON) =>
  sameMoment({ ...pictured(from), at: AT }, pictured(to), now);

describe('what a Live Activity still tells by itself', () => {
  it('is the moment its own clock has reached', () => {
    expect(same({}, { elapsed: 110 })).toBe(true);
  });

  it('is a moment a little early or late', () => {
    expect(same({}, { elapsed: 100, total: 404 })).toBe(true);
    expect(same({}, { elapsed: 120 })).toBe(true);
  });

  it('is not one whose end moved away', () => {
    expect(same({}, { elapsed: 110, total: 600 })).toBe(false);
    expect(same({}, { elapsed: 180 })).toBe(false);
  });

  it('is a moment at another pace that ends when it said', () => {
    expect(same({}, { elapsed: 110, pace: '5 MB/s' })).toBe(true);
  });

  it('is no other title, button or picture', () => {
    expect(same({}, { elapsed: 110, title: 'Heat' })).toBe(false);
    expect(same({}, { elapsed: 110, runs: false, resting: true })).toBe(false);
    expect(
      sameMoment({ ...pictured(), at: AT }, { ...pictured({ elapsed: 110 }), picture: null }, AT),
    ).toBe(false);
  });

  it('is the same share of a bar that stands still', () => {
    const still = { runs: false, total: 200 };

    expect(same({ ...still, elapsed: 100 }, { ...still, elapsed: 101 })).toBe(true);
    expect(same({ ...still, elapsed: 100 }, { ...still, elapsed: 104 })).toBe(false);
    expect(same({ ...still, elapsed: 0 }, { ...still, elapsed: 2 })).toBe(false);
    expect(same({ ...still, total: 0 }, { ...still, elapsed: 0 })).toBe(true);
  });

  it('is not a film somebody moved by ten seconds', () => {
    const film = { ...onTv(), at: AT };
    const paused = { ...onTv({ runs: false, resting: true }), at: AT };

    expect(sameMoment(film, onTv({ elapsed: 1813 }), TEN_SECONDS_ON)).toBe(true);
    expect(sameMoment(film, onTv({ elapsed: 1820 }), TEN_SECONDS_ON)).toBe(false);
    expect(sameMoment(paused, onTv({ runs: false, resting: true, elapsed: 1803 }), AT)).toBe(true);
    expect(sameMoment(paused, onTv({ runs: false, resting: true, elapsed: 1790 }), AT)).toBe(false);
  });
});
