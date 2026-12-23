// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Chapter, PlayerController } from '#ui/components/organisms/player/types';
import { I18nProvider } from '#ui/services/i18n';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import type { View } from './settings/entries';
import { SettingsPanel } from './settings-panel.component';
import { APPEARANCE, controller, GEN } from './settings-panel.fixture';

afterEach(cleanup);

const CHAPTERS: Chapter[] = [
  { startMs: 0, endMs: 96_000, title: 'Cold open', kind: 'intro' },
  { startMs: 96_000, endMs: 754_000, title: 'The plan', kind: 'chapter' },
  { startMs: 754_000, endMs: 1_200_000, title: 'The heist', kind: 'chapter' },
];

const TILE: StoryboardTile = {
  width: 176,
  height: 99,
  sheet: 'sheet.jpg',
  sheetWidth: 1600,
  sheetHeight: 900,
  offsetX: -176,
  offsetY: 0,
  scale: 1.1,
};

function panel(over: { chapters?: Chapter[]; initialView?: View; tile?: StoryboardTile | null }) {
  const player: PlayerController = { ...controller(), cur: 120, seekTo: vi.fn() };
  const onClose = vi.fn();
  render(
    <I18nProvider locale="en">
      <SettingsPanel
        controller={player}
        chapters={over.chapters}
        tileAt={() => over.tile ?? null}
        initialView={over.initialView}
        appearance={APPEARANCE}
        onAppearanceChange={vi.fn()}
        statsOn={false}
        onToggleStats={vi.fn()}
        subtitleGen={GEN}
        onClose={onClose}
      />
    </I18nProvider>,
  );
  return { player, onClose };
}

describe('the chapter list in the player settings', () => {
  it('offers no row for a film without chapters of its own', () => {
    panel({ chapters: [] });

    expect(screen.queryByLabelText('Chapters')).toBeNull();
  });

  it('names the chapter playing on the row that opens the list', () => {
    panel({ chapters: CHAPTERS });

    expect(screen.getByLabelText('Chapters').textContent).toContain('The plan');
  });

  it('lists every chapter with the time it starts at', () => {
    panel({ chapters: CHAPTERS });

    fireEvent.click(screen.getByLabelText('Chapters'));

    expect(screen.getByLabelText('Cold open').textContent).toContain('0:00');
    expect(screen.getByLabelText('The plan').textContent).toContain('1:36');
    expect(screen.getByLabelText('The heist').textContent).toContain('12:34');
  });

  it('marks the chapter playing', () => {
    panel({ chapters: CHAPTERS, initialView: 'chapters' });

    expect(screen.getByLabelText('The plan').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText('The heist').getAttribute('aria-selected')).toBe('false');
  });

  it('goes to the chapter picked and closes the panel on the picture', () => {
    const { player, onClose } = panel({ chapters: CHAPTERS, initialView: 'chapters' });

    fireEvent.click(screen.getByLabelText('The heist'));

    expect(player.seekTo).toHaveBeenCalledWith(754);
    expect(onClose).toHaveBeenCalled();
  });

  it('gives the time alone for a chapter with no name', () => {
    panel({ chapters: [{ startMs: 65_000, endMs: 90_000, title: null }], initialView: 'chapters' });

    expect(screen.getByText('1:05')).toBeTruthy();
  });

  it('shows each chapter its opening frame once the storyboard is ready', () => {
    panel({ chapters: CHAPTERS, initialView: 'chapters', tile: TILE });

    expect(screen.getByLabelText('The heist').querySelector('img')).not.toBeNull();
  });
});
