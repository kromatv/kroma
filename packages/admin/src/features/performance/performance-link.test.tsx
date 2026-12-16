// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { PerfLink } from '#admin/features/performance/performance-link.component';
import { PerfNavContext } from '#admin/features/performance/performance-nav';
import type { PerfSearch } from '#admin/features/performance/performance-tabs';

afterEach(cleanup);

function recordingNav(went: PerfSearch[]) {
  const search: PerfSearch = { tab: 'jobs' };
  return { search, go: (next: PerfSearch) => went.push(next) };
}

it('opens the drawer in place from a press, where the row draws its own pressable', () => {
  const went: PerfSearch[] = [];
  const handed: { onPress?: () => void } = {};
  const Control = (props: Readonly<{ onPress?: () => void; children?: ReactNode }>) => {
    handed.onPress = props.onPress;
    return null;
  };
  const nav = recordingNav(went);
  render(
    <ConsoleStage>
      <PerfNavContext value={nav}>
        <PerfLink open={{ scope: 'job:library.scan' }}>
          <Control />
        </PerfLink>
      </PerfNavContext>
    </ConsoleStage>,
  );

  handed.onPress?.();

  expect(went).toEqual([{ tab: 'jobs', scope: 'job:library.scan' }]);
});
