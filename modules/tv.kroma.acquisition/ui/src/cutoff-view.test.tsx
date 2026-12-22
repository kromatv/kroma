// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CutoffView } from './cutoff-view.component';
import { onStage, press, pressButton } from './stage.fixture';

const seen = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => seen.navigate,
  Link: ({ to, children }: Readonly<{ to: string; children: ReactNode }>) => (
    <a href={to}>{children}</a>
  ),
}));

const LIST = 'GET /acquisition/cutoff';
const SEARCH = 'POST /acquisition/cutoff/search-now';

const FILM = {
  kind: 'movie',
  tmdbId: 603,
  title: 'The Matrix',
  year: 1999,
  posterUrl: '/poster.jpg',
  profileName: 'Living room',
  units: 1,
  below: 1,
  bestQuality: 'webdl-720p',
};

const SHOW = {
  kind: 'show',
  tmdbId: 1399,
  title: 'Shogun',
  profileName: 'Bedroom',
  units: 10,
  below: 4,
};

const openList = (answers: Answers = {}) =>
  onStage(<CutoffView />, { [LIST]: [FILM, SHOW], ...answers });

beforeEach(() => seen.navigate.mockReset());

describe('the titles below their target', () => {
  it('say so when every title reached it', async () => {
    openList({ [LIST]: [] });

    expect(await screen.findByText('acq.cutoffEmpty')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'acq.improveAll' })).toBeNull();
  });

  it('do not pass for reached when they could not be read, and are read again', async () => {
    const answers: Record<string, unknown> = { [LIST]: new Error('the module is starting') };
    onStage(<CutoffView />, answers);
    await screen.findByText('the module is starting');
    expect(screen.queryByText('acq.cutoffEmpty')).toBeNull();
    answers[LIST] = [SHOW];

    pressButton('error.retry');

    expect(await screen.findByText('Shogun')).toBeTruthy();
  });

  it('are listed with their profile, their best file and how many fall short', async () => {
    openList();

    expect(await screen.findByText('The Matrix')).toBeTruthy();
    expect(screen.getByText('acq.kindMovie · 1999')).toBeTruthy();
    expect(screen.getByText('acq.kindShow')).toBeTruthy();
    expect(screen.getByText('Living room')).toBeTruthy();
    expect(screen.getByText('WEB-DL 720p')).toBeTruthy();
    expect(screen.getByText('common.none')).toBeTruthy();
    expect(screen.getByText('acq.belowOfFilms {"count":1,"units":1}')).toBeTruthy();
    expect(screen.getByText('acq.belowOfEpisodes {"count":4,"units":10}')).toBeTruthy();
  });

  it('open their monitoring page from the row and from the title', async () => {
    openList();
    const title = await screen.findByText('Shogun');

    press(screen.getByText('Bedroom'));

    expect(seen.navigate).toHaveBeenCalledWith({ to: '/admin/monitoring/show/1399' });
    expect(title.closest('a')?.getAttribute('href')).toBe('/admin/monitoring/show/1399');
  });

  it('are searched again all at once', async () => {
    const { requests } = openList({ [SEARCH]: { started: true, units: 5 } });
    await screen.findByText('Shogun');

    pressButton('acq.improveAll');

    expect(await screen.findByText('acq.searchStarted')).toBeTruthy();
    expect(requests.map((sent) => sent.route)).toEqual([LIST, SEARCH]);
  });
});
