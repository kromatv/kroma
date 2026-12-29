import { sizedBy, windowWidth } from '@kromatv/ui/testing';
import { act, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HeldTitle, TitleMenuProps } from '#app/shared/platform/app-platform';
import { recordingLifts, recordingMenus } from '#app/shared/platform/app-platform.fixture';
import { drawInShell } from '../home-shell.fixture';
import { startedEpisode, startedFilm } from '../row-entry.fixture';
import { ResumeShape } from './resume-shape.component';

const HOUR = 3_600_000;

const film = startedFilm('itm_heat', HOUR, 2 * HOUR);
const episode = startedEpisode('itm_2', 'Severance', 900_000);
const next = startedEpisode('itm_3', 'Andor', 0);

const names = () => screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'));

const filled = () =>
  screen.queryAllByRole('progressbar').map((bar) => bar.getAttribute('aria-valuenow'));

beforeAll(() => sizedBy(() => ({ width: 1440, height: 400 })));

beforeEach(() => {
  windowWidth(390);
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 20) });
});

describe('what the viewer left part way', () => {
  it('starts with the last one, large, with the time it would end', () => {
    drawInShell(<ResumeShape entries={[film, episode]} />);

    expect(names()[0]).toBe('Resume, itm_heat, 1h00 left');
    expect(screen.getByText('1h00 left, ends at 9:00 PM')).toBeTruthy();
    expect(filled()).toContain('50');
  });

  it('keeps the time right while the page stays open', () => {
    drawInShell(<ResumeShape entries={[film]} />);

    act(() => {
      vi.advanceTimersByTime(120_000);
    });

    expect(screen.getByText('1h00 left, ends at 9:02 PM')).toBeTruthy();
  });

  it('lists the others, each with its episode and the time left once it is started', () => {
    drawInShell(<ResumeShape entries={[film, episode, next]} />);

    expect(names().slice(1)).toEqual(['Severance, S01E02 · 45min left', 'Andor, S01E02 · 1h00']);
  });

  it.each([390, 1440])('is one title alone at %i px', (width) => {
    windowWidth(width);

    drawInShell(<ResumeShape entries={[film]} />);

    expect(names()).toHaveLength(1);
  });

  it('sets the others beside the large one on a wide page', () => {
    windowWidth(1440);

    drawInShell(<ResumeShape entries={[film, episode, next]} />);

    expect(names()).toHaveLength(3);
  });

  it('plays on at a press, and offers its quick actions under a long one', () => {
    const held: HeldTitle[] = [];

    drawInShell(<ResumeShape entries={[film]} />, recordingMenus(held));

    expect(screen.getByRole('link').getAttribute('href')).toBe('/watch/itm_heat');
    expect(held[0]).toMatchObject({ kind: 'resume', item: { id: 'itm_heat' } });
  });

  it('lifts the large one as it stands, and a line with the ground under its words', () => {
    const lifts: TitleMenuProps['lift'][] = [];
    windowWidth(1440);

    drawInShell(<ResumeShape entries={[film, episode]} />, recordingLifts(lifts));

    expect(new Set(lifts)).toEqual(new Set(['bare', 'page']));
  });

  it('draws no picture before its server is known', () => {
    drawInShell(<ResumeShape entries={[film]} />, { client: null });

    expect(document.querySelector('img')).toBeNull();
  });
});
