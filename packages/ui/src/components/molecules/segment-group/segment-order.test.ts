import { describe, expect, it } from 'vitest';
import { nextSegment, segmentOrder, tabStopOf } from './segment-order';

const views = segmentOrder([
  { value: 'grid' },
  { value: 'list', disabled: true },
  { value: 'table' },
  { value: 'map' },
]);

describe('the segments a group walks', () => {
  it('keeps the order they were written in and notes the disabled ones', () => {
    expect(views).toEqual({ order: ['grid', 'list', 'table', 'map'], off: new Set(['list']) });
  });

  it('goes over a disabled segment both ways', () => {
    expect(nextSegment(views, 'grid', 1)).toBe('table');
    expect(nextSegment(views, 'table', -1)).toBe('grid');
  });

  it('goes round both ends', () => {
    expect(nextSegment(views, 'map', 1)).toBe('grid');
    expect(nextSegment(views, 'grid', -1)).toBe('map');
  });

  it('has nowhere to go from a value it does not hold', () => {
    expect(nextSegment(views, 'nowhere', 1)).toBeUndefined();
  });

  it('has nowhere to go when every other segment is disabled', () => {
    const alone = segmentOrder([{ value: 'grid' }, { value: 'list', disabled: true }]);

    expect(nextSegment(alone, 'grid', 1)).toBeUndefined();
  });
});

describe('the segment Tab stops at', () => {
  it('is the selected one', () => {
    expect(tabStopOf(views, 'table')).toBe('table');
  });

  it('is the first one that is not disabled when nothing is selected', () => {
    const first = segmentOrder([{ value: 'list', disabled: true }, { value: 'table' }]);

    expect(tabStopOf(first, '')).toBe('table');
  });
});
