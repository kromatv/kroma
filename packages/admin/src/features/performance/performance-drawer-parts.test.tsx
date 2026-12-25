// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type PerfSegmentFigure,
  PerfSegments,
} from '#admin/features/performance/performance-drawer-parts.component';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

afterEach(cleanup);

const LINES: PerfSegmentFigure[] = [
  { segment: { key: '1', kind: 'sql', label: 'SELECT 1', origin: 'core' }, figure: '3×' },
  { segment: { key: '2', kind: 'span', label: 'read_disks', origin: null }, figure: '1×' },
];

function segments(lines: readonly PerfSegmentFigure[]) {
  render(
    <KitProvider>
      <ConsoleStage>
        <PerfSegments titleKey="perf.colRepeat" lines={lines} />
      </ConsoleStage>
    </KitProvider>,
  );
}

describe('the segments a drawer names', () => {
  it('links each one to its own drawer, with where it comes from and its figure', () => {
    segments(LINES);

    const [statement, span] = screen.getAllByRole('link');

    expect(statement?.getAttribute('href')).toBe('/admin/performance?segment=k1');
    expect(statement?.textContent).toBe('SELECT 1core3×');
    expect(span?.textContent).toBe('read_disksspan1×');
  });

  it('draws neither a title nor a group when there is none', () => {
    segments([]);

    expect(screen.queryByText('Repeats')).toBeNull();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
