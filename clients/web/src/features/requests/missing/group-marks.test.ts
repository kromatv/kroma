import { describe, expect, it } from 'vitest';
import { missingEntry } from '../requests.fixture';
import { groupMarks } from './group-marks';
import { epKey, groupByTitle } from './missing-model';

const FIRST = missingEntry({ episode: 1 });
const SECOND = missingEntry({ episode: 2 });
const NONE = new Set<string>();
const ONE = new Set([epKey(FIRST)]);
const BOTH = new Set([epKey(FIRST), epKey(SECOND)]);
const UNTOUCHED = { busyKeys: NONE, startedKeys: NONE, selected: NONE };

const marks = (over: Partial<typeof UNTOUCHED>) =>
  groupByTitle([FIRST, SECOND]).map((group) => groupMarks(group, { ...UNTOUCHED, ...over }));

describe('where the rows of a title stand together', () => {
  it('is nowhere until something is picked or asked for', () => {
    expect(marks({})).toEqual([
      { busy: false, started: false, allPicked: false, somePicked: false },
    ]);
  });

  it('is busy as soon as one of them is', () => {
    expect(marks({ busyKeys: ONE })).toMatchObject([{ busy: true }]);
  });

  it('is started once every one of them is, and none is asked for again', () => {
    expect(marks({ startedKeys: ONE })).toMatchObject([{ started: false }]);
    expect(marks({ startedKeys: BOTH })).toMatchObject([{ started: true }]);
    expect(marks({ startedKeys: BOTH, busyKeys: ONE })).toMatchObject([{ started: false }]);
  });

  it('is picked in part until every one of them is', () => {
    expect(marks({ selected: ONE })).toMatchObject([{ allPicked: false, somePicked: true }]);
    expect(marks({ selected: BOTH })).toMatchObject([{ allPicked: true, somePicked: false }]);
  });
});
