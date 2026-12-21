// @vitest-environment jsdom

import { createQueryClient } from '@kromatv/client/query';
import type { ItemId } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { onScreen, windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  type AppPlatform,
  AppPlatformContext,
  type HeldTitle,
  type PlayPressProps,
} from '#app/shared/platform/app-platform';
import { recordingMenus, testPlatform } from '#app/shared/platform/app-platform.fixture';
import { ContinueRail } from './continue-rail.component';
import { startedEpisode, startedFilm } from './row-entry.fixture';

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

function drawUnderRemote(ui: ReactElement, shell: AppPlatform) {
  return render(
    onScreen(
      <Sidebar.Root>
        <AppPlatformContext value={shell}>{ui}</AppPlatformContext>
      </Sidebar.Root>,
      { remote: true },
    ),
  );
}

async function press(key: string) {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function recordingPlays(played: ItemId[]): AppPlatform {
  return {
    ...SHELL,
    PlayPress: ({ children }: PlayPressProps) => children((id) => played.push(id)),
  };
}

beforeEach(() => {
  windowWidth(1440);
});
afterEach(() => {
  windowWidth(0);
  cleanup();
});

describe('a continue rail', () => {
  it('draws a tile for each title the viewer left part way', () => {
    draw(
      <ContinueRail
        entries={[startedFilm('itm_1', 600_000, 6_000_000), startedEpisode('itm_2', 'Andor', 0)]}
      />,
    );

    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it("names an episode by its show, with the episode's tag under it", () => {
    draw(<ContinueRail entries={[startedEpisode('itm_2', 'Severance', 900_000)]} />);

    expect(screen.getByText('Severance')).toBeTruthy();
    expect(screen.getByText('S01E02')).toBeTruthy();
  });

  it('draws how far into each title the viewer is over its art', () => {
    draw(<ContinueRail entries={[startedEpisode('itm_2', 'Severance', 900_000)]} />);

    const bar = screen.getByRole('progressbar', { name: 'Severance' });
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
  });

  it('links each tile to the player, opening its title', () => {
    draw(<ContinueRail entries={[startedEpisode('itm_2', 'Severance', 900_000)]} />);

    expect(screen.getByRole('link', { name: 'Severance' }).getAttribute('href')).toBe(
      '/watch/itm_2',
    );
  });

  it('plays the title a tile stands for when OK is pressed on it', async () => {
    const played: ItemId[] = [];
    drawUnderRemote(
      <ContinueRail entries={[startedFilm('itm_1', 600_000, 6_000_000)]} />,
      recordingPlays(played),
    );
    await press('ArrowRight');

    await press('Enter');

    expect(played).toEqual(['itm_1']);
  });

  it("hands the shell's quick actions the film or episode each tile resumes", () => {
    const held: HeldTitle[] = [];
    const resumed = startedEpisode('itm_2', 'Severance', 900_000);
    draw(<ContinueRail entries={[resumed]} />, { ...SHELL, ...recordingMenus(held) });

    expect(held).toContainEqual({ kind: 'resume', item: resumed.item });
  });
});
