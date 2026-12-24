import { describe, expect, it } from 'vitest';
import { longestTaskWindow, type TraceEvent, traceSummary } from './perf-trace';

const event = (over: Partial<TraceEvent> = {}): TraceEvent => ({
  name: 'RunTask',
  ph: 'X',
  ts: 100,
  dur: 1_000,
  ...over,
});

describe('longestTaskWindow', () => {
  it('spans the longest task of the trace', () => {
    const events = [event(), event({ ts: 5_000, dur: 90_000 }), event({ ts: 99_000, dur: 2_000 })];

    expect(longestTaskWindow(events)).toEqual({ start: 5_000, end: 95_000 });
  });

  it('keeps the first of two tasks that lasted as long', () => {
    expect(longestTaskWindow([event({ ts: 1 }), event({ ts: 2 })])).toEqual({
      start: 1,
      end: 1_001,
    });
  });

  it.each([
    ['another kind of work', { name: 'Layout' }],
    ['a mark with no span', { ph: 'I' }],
    ['a task with no length', { dur: undefined }],
    ['a task with no start', { ts: undefined }],
    ['a task that took no time', { dur: 0 }],
    ['a task that starts the clock', { ts: 0 }],
  ])('finds no window in %s', (_, over) => {
    expect(longestTaskWindow([event(over)])).toBeNull();
  });

  it('finds no window in an empty trace', () => {
    expect(longestTaskWindow([])).toBeNull();
  });
});

describe('traceSummary', () => {
  it('adds up the milliseconds of each kind of work', () => {
    const summary = traceSummary([
      event({ name: 'Layout', dur: 3_000 }),
      event({ name: 'Layout', dur: 4_000 }),
      event({ name: 'Paint', dur: 2_000 }),
    ]);

    expect(summary).toEqual({ Layout: 7, Paint: 2, longTasks: 0, longestTaskMs: 0 });
  });

  it('counts a task of fifty milliseconds as a long one', () => {
    const tasks = [event({ dur: 50_000 }), event({ dur: 49_000 }), event({ dur: 80_000 })];

    expect(traceSummary(tasks)).toEqual({ RunTask: 179, longTasks: 2, longestTaskMs: 80 });
  });

  it('leaves out work it does not name, marks and events with no length', () => {
    const summary = traceSummary([
      event({ name: 'V8.Compile' }),
      event({ ph: 'I' }),
      event({ dur: undefined }),
    ]);

    expect(summary).toEqual({ longTasks: 0, longestTaskMs: 0 });
  });
});
