// @vitest-environment jsdom

import { createQueryClient } from '@kromatv/client/query';
import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AppPlatform,
  AppPlatformContext,
  type HeldTitle,
} from '#app/shared/platform/app-platform';
import { recordingMenus, testPlatform } from '#app/shared/platform/app-platform.fixture';
import { RankedRail } from './ranked-rail.component';
import { movieEntry, rowsOf, showEntry } from './row-entry.fixture';

const SHELL = testPlatform({ client: createQueryClient({ baseUrl: 'https://nas.test' }) });

function draw(ui: ReactElement, shell: AppPlatform = SHELL) {
  return render(
    <I18nProvider locale="en">
      <Sidebar.Root>
        <AppPlatformContext value={shell}>{ui}</AppPlatformContext>
      </Sidebar.Root>
    </I18nProvider>,
  );
}

function scrollToEnd(within: HTMLElement) {
  for (let at = within.parentElement; at; at = at.parentElement) {
    if (declared(at, 'overflow-x') === 'auto' || declared(at, 'overflow-x') === 'scroll') {
      fireEvent.scroll(at, { target: { scrollLeft: 100_000 } });
      return;
    }
  }
  throw new Error('the rail has no scroller');
}

const titles = (count: number) =>
  rowsOf(...Array.from({ length: count }, (_, i) => movieEntry(`itm_${i + 1}`, `Film ${i + 1}`)));

beforeEach(() => {
  vi.useFakeTimers();
  windowWidth(390);
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  vi.useRealTimers();
});

describe('a ranked rail', () => {
  it('names each poster by its rank and its title', () => {
    draw(<RankedRail entries={rowsOf(movieEntry('itm_1', 'Heat'), showEntry('shw_1', 'Andor'))} />);

    expect(screen.getByRole('link', { name: 'Number 1, Heat' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Number 2, Andor' })).toBeTruthy();
  });

  it('keeps the rank the server gave a title a filter left in the row', () => {
    const filtered = rowsOf(showEntry('shw_1', 'Andor'), movieEntry('itm_1', 'Heat')).slice(1);

    draw(<RankedRail entries={filtered} />);

    expect(screen.getByRole('link', { name: 'Number 2, Heat' })).toBeTruthy();
  });

  it('draws the first ten titles and no more', () => {
    draw(<RankedRail entries={titles(12)} />);

    scrollToEnd(screen.getByRole('link', { name: 'Number 1, Film 1' }));

    expect(screen.getByRole('link', { name: 'Number 10, Film 10' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Number 11, Film 11' })).toBeNull();
  });

  it("links each poster to its title's own page", () => {
    draw(<RankedRail entries={rowsOf(showEntry('shw_1', 'Andor'))} />);

    expect(screen.getByRole('link', { name: 'Number 1, Andor' }).getAttribute('href')).toBe(
      '/show/shw_1',
    );
  });

  it("hands the shell's quick actions each poster's title by its own page", () => {
    const held: HeldTitle[] = [];
    draw(<RankedRail entries={rowsOf(movieEntry('itm_1', 'Dune'))} />, {
      ...SHELL,
      ...recordingMenus(held),
    });

    expect(held).toContainEqual({ kind: 'movie', id: 'itm_1', name: 'Dune' });
  });
});
