import { echoT as t } from '@kromatv/module-sdk/testing';
import { describe, expect, it } from 'vitest';
import { episode, film, removed } from './cleanup.fixture';
import { isUnderWay, outcomeOf, removalGroups, stageOf, timeLeft } from './removal-text';

const DAY = 24 * 60 * 60 * 1000;

describe('stageOf', () => {
  it('waits while the bin still holds the files, and is deleted after', () => {
    expect(stageOf({ state: 'removed', leavesAt: 1 })).toBe('waiting');
    expect(stageOf({ state: 'removed', leavesAt: null })).toBe('deleted');
  });

  it('is under way both to the bin and back', () => {
    const states = ['queued', 'removing', 'returning'] as const;

    expect(states.map((state) => stageOf({ state }))).toEqual(states.map(() => 'underWay'));
    expect(states.every((state) => isUnderWay({ state }))).toBe(true);
    expect(isUnderWay({ state: 'removed' })).toBe(false);
  });
});

describe('removalGroups', () => {
  it('shows the episodes of a show confirmed together as one', () => {
    const groups = removalGroups([
      removed(1, episode('Dark', 1)),
      removed(2, episode('Dark', 2)),
      removed(3, film('Heat')),
    ]);

    expect(groups.map(({ rows }) => rows.map(({ id }) => id))).toEqual([[1, 2], [3]]);
  });

  it('keeps apart what was confirmed at another time or ended another way', () => {
    const groups = removalGroups([
      removed(1, episode('Dark', 1)),
      removed(2, episode('Dark', 2), { askedAt: 5 }),
      removed(3, episode('Dark', 3), { state: 'failed', leavesAt: null, reason: 'notMoved' }),
      removed(4, episode('Dark', 4), { state: 'failed', leavesAt: null, reason: 'noBin' }),
    ]);

    expect(groups).toHaveLength(4);
  });
});

describe('timeLeft', () => {
  it('counts a day begun as a day, and never says none', () => {
    const now = 100 * DAY;

    const left = [now + 9.2 * DAY, now + 1, now - DAY].map((at) => timeLeft(t, at, now));

    expect(left).toEqual([10, 1, 1].map((count) => `cleanup.daysLeft {"count":${count}}`));
  });
});

describe('outcomeOf', () => {
  it('gives the reason before anything else', () => {
    const failed = { state: 'failed', reason: 'notMoved', leavesAt: null } as const;

    expect(outcomeOf(t, failed)).toBe('cleanup.reason.notMoved');
  });

  it('says how long what waits in the bin can come back', () => {
    const waiting = { state: 'removed', reason: null, leavesAt: Date.now() + DAY } as const;

    expect(outcomeOf(t, waiting)).toBe('cleanup.daysLeft {"count":1}');
  });

  it('names the old bin that holds a title, whatever kept it from going back', () => {
    const left = { state: 'removed', reason: 'gone', leftIn: '/old/bin' } as const;

    expect(stageOf(left)).toBe('outOfReach');
    expect(outcomeOf(t, left)).toBe('cleanup.leftIn {"folder":"/old/bin"}');
  });

  it('explains what stayed, and says nothing of what went as asked', () => {
    expect(outcomeOf(t, { state: 'stayed' })).toBe('cleanup.reason.stayed');
    expect(outcomeOf(t, { state: 'back' })).toBe('');
  });
});
