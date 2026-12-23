import { describe, expect, it } from 'vitest';
import { advance, firstFeed, KEEP_SECS } from './advance';
import type { Feed, Why } from './feed';

const START = 1_800_000_000;
const MINUTE = 60;
const WELL_AGAIN = [null, null, null, null, null, null];

const round = (relay: Why | null, site: Why | null = null) =>
  new Map([
    ['site', site],
    ['relay', relay],
  ]);

function after(answers: readonly (Why | null)[], from: Feed = firstFeed('edge', START)): Feed {
  return answers.reduce((feed, why) => advance(feed, round(why), feed.checkedAt + MINUTE), from);
}

describe('a round of a watcher', () => {
  it('remembers since when it watches each service', () => {
    const feed = after([null, null, null]);

    expect(feed.checkedAt).toBe(START + 3 * MINUTE);
    expect(feed.services).toEqual({ site: START + MINUTE, relay: START + MINUTE });
  });

  it('claims no more time than it remembers the incidents of', () => {
    const old = { ...after([null]), checkedAt: START + KEEP_SECS + 5 * MINUTE };

    const feed = advance(old, round(null), START + KEEP_SECS + 6 * MINUTE);

    expect(feed.services).toEqual({ site: START + 6 * MINUTE, relay: START + 6 * MINUTE });
  });

  it('forgets a service that nobody asks any more', () => {
    const feed = advance(after([null]), new Map([['site', null]]), START + 2 * MINUTE);

    expect(Object.keys(feed.services)).toEqual(['site']);
  });

  it('holds a first failure as a doubt and not as an incident', () => {
    const feed = after([null, 'silent']);

    expect(feed.incidents).toEqual([]);
    expect(feed.doubts).toEqual({ relay: { from: START + 2 * MINUTE, why: 'silent' } });
  });

  it('drops a doubt when the service answers the next time', () => {
    const feed = after(['silent', null]);

    expect(feed.doubts).toEqual({});
    expect(feed.incidents).toEqual([]);
  });

  it('opens an incident at the first of two failures in a row', () => {
    const feed = after([null, 'error', 'silent']);

    expect(feed.doubts).toEqual({});
    expect(feed.incidents).toEqual([
      { service: 'relay', from: START + 2 * MINUTE, to: null, why: 'error' },
    ]);
  });

  it('keeps one incident open for as long as the service fails', () => {
    const feed = after(['error', 'error', 'silent', 'wrong']);

    expect(feed.incidents).toEqual([
      { service: 'relay', from: START + MINUTE, to: null, why: 'error' },
    ]);
  });

  it('ends an incident with the first right answer', () => {
    const feed = after(['error', 'error', null]);

    expect(feed.incidents).toEqual([
      { service: 'relay', from: START + MINUTE, to: START + 3 * MINUTE, why: 'error' },
    ]);
  });

  it('keeps the last incident open when there was one before it', () => {
    const feed = after(['error', 'error', ...WELL_AGAIN, 'silent', 'silent', 'silent']);

    expect(feed.doubts).toEqual({});
    expect(feed.incidents).toEqual([
      { service: 'relay', from: START + MINUTE, to: START + 3 * MINUTE, why: 'error' },
      { service: 'relay', from: START + 9 * MINUTE, to: null, why: 'silent' },
    ]);
  });

  it('reopens the last incident and leaves the ones before it', () => {
    const feed = after([
      'error',
      'error',
      ...WELL_AGAIN,
      'wrong',
      'wrong',
      null,
      'silent',
      'silent',
    ]);

    expect(feed.incidents).toEqual([
      { service: 'relay', from: START + MINUTE, to: START + 3 * MINUTE, why: 'error' },
      { service: 'relay', from: START + 9 * MINUTE, to: null, why: 'wrong' },
    ]);
  });

  it('reopens an incident when the service fails again right after it came back', () => {
    const feed = after(['error', 'error', null, 'silent', 'silent']);

    expect(feed.incidents).toEqual([
      { service: 'relay', from: START + MINUTE, to: null, why: 'error' },
    ]);
  });

  it('opens a second incident when the service fails again five minutes later', () => {
    const feed = after(['error', 'error', null, null, null, null, null, 'silent', 'silent']);

    expect(feed.incidents.map(({ from, to }) => [from, to])).toEqual([
      [START + MINUTE, START + 3 * MINUTE],
      [START + 8 * MINUTE, null],
    ]);
  });

  it('keeps the incidents of two services apart, in the order they began', () => {
    const first = advance(firstFeed('host', START), round('error', null), START + MINUTE);
    const second = advance(first, round('error', 'silent'), START + 2 * MINUTE);

    const feed = advance(second, round('error', 'silent'), START + 3 * MINUTE);

    expect(feed.incidents.map(({ service, from }) => [service, from])).toEqual([
      ['relay', START + MINUTE],
      ['site', START + 2 * MINUTE],
    ]);
  });
});

describe('a watcher that was away', () => {
  it('says when it was not looking', () => {
    const feed = advance(after([null]), round(null), START + MINUTE + 181);

    expect(feed.pauses).toEqual([{ from: START + MINUTE, to: START + MINUTE + 181 }]);
  });

  it('takes a late round for a round and not for a pause', () => {
    const feed = advance(after([null]), round(null), START + MINUTE + 180);

    expect(feed.pauses).toEqual([]);
  });

  it('does not join a failure from before it left to one from after', () => {
    const feed = advance(after(['silent']), round('silent'), START + 3600);

    expect(feed.incidents).toEqual([]);
    expect(feed.doubts).toEqual({ relay: { from: START + 3600, why: 'silent' } });
  });
});

describe('ninety days later', () => {
  it('forgets the incidents and the pauses that ended before', () => {
    const old: Feed = {
      ...firstFeed('edge', START + KEEP_SECS),
      incidents: [
        { service: 'relay', from: START - MINUTE, to: START, why: 'error' },
        { service: 'relay', from: START, to: START + MINUTE, why: 'error' },
      ],
      pauses: [
        { from: START - MINUTE, to: START },
        { from: START, to: START + MINUTE },
      ],
    };

    const feed = advance(old, round(null), START + KEEP_SECS);

    expect(feed.incidents).toEqual([
      { service: 'relay', from: START, to: START + MINUTE, why: 'error' },
    ]);
    expect(feed.pauses).toEqual([{ from: START, to: START + MINUTE }]);
  });

  it('keeps an incident that never ended, however old', () => {
    const open = { service: 'relay', from: START, to: null, why: 'error' as const };
    const old: Feed = { ...firstFeed('edge', START + 2 * KEEP_SECS), incidents: [open] };

    const feed = advance(old, round('error'), old.checkedAt + MINUTE);

    expect(feed.incidents).toEqual([open]);
  });

  it('keeps no more than the last thousand incidents', () => {
    const incidents = Array.from({ length: 1000 }, (_, index) => ({
      service: 'site',
      from: START + index * 600,
      to: START + index * 600 + MINUTE,
      why: 'error' as const,
    }));
    const now = START + 1000 * 600;
    const old: Feed = {
      ...firstFeed('edge', now),
      doubts: { relay: { from: now, why: 'silent' } },
      incidents,
    };

    const feed = advance(old, round('silent'), now + MINUTE);

    expect(feed.incidents).toHaveLength(1000);
    expect(feed.incidents[0]?.from).toBe(START + 600);
    expect(feed.incidents.at(-1)?.service).toBe('relay');
  });
});
