import { describe, expect, it } from 'vitest';
import type { LiveActivity } from './activity';
import { pictured } from './activity.fixture';
import { sameMoment } from './same-moment';

const AT = 1_000_000;
const TEN_SECONDS_ON = AT + 10_000;

const same = (from: Partial<LiveActivity>, to: Partial<LiveActivity>, now = TEN_SECONDS_ON) =>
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
});
