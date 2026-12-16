import { describe, expect, it } from 'vitest';
import { matching, WAITING } from '#admin/features/reports/reports-filter';
import { filed } from '#admin/features/reports/reports.fixture';

const QUEUE = [
  filed({ id: 'r1', title: 'Dune' }),
  filed({ id: 'r2', title: 'Arrival', category: 'audio', status: 'resolved', by: 'Bruno' }),
  filed({ id: 'r3', title: 'Severance', category: 'subtitles', status: 'dismissed', by: null }),
  filed({ id: 'r4', title: 'Dune: Part Two', category: 'video' }),
];

const ids = (reports: readonly { id: string }[]) => reports.map((report) => report.id);

describe('which reports the queue keeps', () => {
  it('opens on the ones still waiting for someone', () => {
    expect(ids(matching(QUEUE, WAITING))).toEqual(['r1', 'r4']);
  });

  it('keeps every state and category when both are opened up', () => {
    expect(ids(matching(QUEUE, { status: 'all', category: 'all', q: '' }))).toHaveLength(4);
  });

  it('narrows to one category within the state', () => {
    expect(ids(matching(QUEUE, { ...WAITING, category: 'video' }))).toEqual(['r4']);
  });

  it.each([
    ['a title, ignoring case and spaces around it', '  DUNE ', ['r1', 'r4']],
    ['the person who filed it', 'bruno', ['r2']],
  ])('finds %s', (_, q, expected) => {
    expect(ids(matching(QUEUE, { status: 'all', category: 'all', q }))).toEqual(expected);
  });

  it('finds nothing by reporter on a report whose reporter is gone', () => {
    expect(matching(QUEUE, { status: 'dismissed', category: 'all', q: 'ana' })).toEqual([]);
  });
});
