// @vitest-environment jsdom

import type { ItemId } from '@kromatv/client/media';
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
import { recordingMenus } from '#app/shared/platform/app-platform.fixture';
import { drawInShell, homeShell } from './home-shell.fixture';
import { ContinueRail } from './continue-rail.component';
import { startedEpisode, startedFilm } from './row-entry.fixture';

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
  return homeShell({
    PlayPress: ({ children }: PlayPressProps) => children((id) => played.push(id)),
  });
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
    drawInShell(
      <ContinueRail
        entries={[startedFilm('itm_1', 600_000, 6_000_000), startedEpisode('itm_2', 'Andor', 0)]}
      />,
    );

    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it("names an episode by its show, with the episode's tag under it", () => {
    drawInShell(<ContinueRail entries={[startedEpisode('itm_2', 'Severance', 900_000)]} />);

    expect(screen.getByText('Severance')).toBeTruthy();
    expect(screen.getByText('S01E02')).toBeTruthy();
  });

  it('draws how far into each title the viewer is over its art', () => {
    drawInShell(<ContinueRail entries={[startedEpisode('itm_2', 'Severance', 900_000)]} />);

    const bar = screen.getByRole('progressbar', { name: 'Severance' });
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
  });

  it('links each tile to the player, opening its title', () => {
    drawInShell(<ContinueRail entries={[startedEpisode('itm_2', 'Severance', 900_000)]} />);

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
    drawInShell(<ContinueRail entries={[resumed]} />, recordingMenus(held));

    expect(held).toContainEqual({ kind: 'resume', item: resumed.item });
  });
});
