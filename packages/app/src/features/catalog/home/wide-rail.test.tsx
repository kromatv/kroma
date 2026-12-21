// @vitest-environment jsdom

import { createQueryClient } from '@kromatv/client/query';
import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  type AppPlatform,
  AppPlatformContext,
  type HeldTitle,
} from '#app/shared/platform/app-platform';
import { recordingMenus, testPlatform } from '#app/shared/platform/app-platform.fixture';
import { movieEntry, rowsOf, showEntry } from './row-entry.fixture';
import { WideRail } from './wide-rail.component';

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

beforeEach(() => {
  windowWidth(390);
});
afterEach(cleanup);

describe('a wide rail', () => {
  it('writes each title under its art, with the note the server wrote for it', () => {
    const entries = [
      { entry: showEntry('shw_1', 'Severance'), rank: 1, note: '2 new episodes' },
      { entry: showEntry('shw_2', 'Andor'), rank: 2, note: null },
    ];

    draw(<WideRail entries={entries} />);

    expect(screen.getByText('Severance')).toBeTruthy();
    expect(screen.getByText('2 new episodes')).toBeTruthy();
    expect(screen.getByText('Andor')).toBeTruthy();
  });

  it('draws how far into a show the viewer is over its art', () => {
    draw(<WideRail entries={rowsOf(showEntry('shw_1', 'Severance', 40))} />);

    expect(screen.getByRole('progressbar', { name: 'Severance' })).toBeTruthy();
  });

  it('draws no progress over a film', () => {
    draw(<WideRail entries={rowsOf(movieEntry('itm_1', 'Heat'))} />);

    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('links each title to its own page', () => {
    draw(<WideRail entries={rowsOf(movieEntry('itm_1', 'Heat'), showEntry('shw_1', 'Andor'))} />);

    expect(screen.getByRole('link', { name: 'Heat' }).getAttribute('href')).toBe('/movie/itm_1');
    expect(screen.getByRole('link', { name: 'Andor' }).getAttribute('href')).toBe('/show/shw_1');
  });

  it("hands the shell's quick actions each title by its own page", () => {
    const held: HeldTitle[] = [];
    draw(<WideRail entries={rowsOf(showEntry('shw_1', 'Severance'))} />, {
      ...SHELL,
      ...recordingMenus(held),
    });

    expect(held).toContainEqual({ kind: 'show', id: 'shw_1', name: 'Severance' });
  });
});
