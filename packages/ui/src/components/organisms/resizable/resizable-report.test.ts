import { describe, expect, it, vi } from 'vitest';
import { createLayoutReport } from './resizable-report';

const byReader = (reason: string) => ({ reason, source: 'user' as const });

function reporting() {
  const told = vi.fn();
  return { told, report: createLayoutReport(told) };
}

describe('createLayoutReport', () => {
  it('says whether a change ends a gesture, and whether a reader made it', () => {
    const { told, report } = reporting();

    report.tell([40, 60], byReader('drag'));
    report.tell([30, 70], byReader('commit'));
    report.tell([20, 80], { reason: 'commit', source: 'tool' });

    expect(told.mock.calls).toEqual([
      [[40, 60], { committed: false, user: true }],
      [[30, 70], { committed: true, user: true }],
      [[20, 80], { committed: true, user: false }],
    ]);
  });

  it('keeps quiet about a layout read back from the store, and about none', () => {
    const { told, report } = reporting();

    report.tell([40, 60], byReader('restore'));
    report.tell(null, byReader('commit'));

    expect(told).not.toHaveBeenCalled();
    expect(report.heard([40, 60])).toBe(false);
  });

  it('says once that a drag is over', () => {
    const { told, report } = reporting();
    report.tell([40, 60], byReader('drag'));

    report.settle([40, 60]);
    report.settle([40, 60]);

    expect(told.mock.calls.slice(1)).toEqual([[[40, 60], { committed: true, user: true }]]);
  });

  it('has nothing to settle before a drag, or after a change that ended by itself', () => {
    const { told, report } = reporting();
    report.settle([50, 50]);
    report.tell([40, 60], byReader('commit'));

    report.settle([40, 60]);

    expect(told).toHaveBeenCalledTimes(1);
  });

  it('follows a layout the caller has not heard yet, as one nobody asked for', () => {
    const { told, report } = reporting();
    report.tell([40, 60], byReader('drag'));

    report.follow([40, 60]);
    report.follow([45, 55]);

    expect(told.mock.calls.slice(1)).toEqual([[[45, 55], { committed: true, user: false }]]);
    expect(report.heard([45, 55])).toBe(true);
  });
});
