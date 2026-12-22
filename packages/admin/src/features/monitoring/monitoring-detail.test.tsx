// @vitest-environment jsdom

import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BarDrawsBack } from '#admin/shared/platform/admin-platform.fixture';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { MonitoringDetailScreen } from '#admin/features/monitoring/monitoring-detail.component';
import {
  detailHost,
  FILM_LEDGER,
  followedShow,
  MANAGER,
  openDetail,
  press,
  showLedger,
} from '#admin/features/monitoring/monitoring.fixture';

afterEach(cleanup);

const FOLLOWED = [followedShow()];

const TITLE = 'PUT /monitoring/show/126308';

function openInBar(ledger: unknown = showLedger()) {
  const client = answeringClient({
    'GET /monitoring': [],
    'GET /monitoring/show/126308/ledger': ledger,
  });
  detailHost.render(
    <ConsoleStage client={client} user={MANAGER}>
      <BarDrawsBack>
        <MonitoringDetailScreen kind="show" tmdbId={126308} />
      </BarDrawsBack>
    </ConsoleStage>,
  );
}

async function openSettings() {
  press(await screen.findByRole('button', { name: 'Follow settings' }));
}

describe('a title the library may follow, on a phone', () => {
  beforeEach(() => {
    windowWidth(390);
  });

  it('shows the title and its seasons', async () => {
    openDetail();

    expect(await screen.findByText('A shipwrecked sailor lands in feudal Japan.')).toBeTruthy();
    expect(screen.getByText('Seasons')).toBeTruthy();
    expect(screen.getByText('Season 1')).toBeTruthy();
  });

  it('follows it from its header', async () => {
    const heard = openDetail();
    await screen.findByText('Seasons');

    press(screen.getByRole('button', { name: 'Monitor' }));

    await waitFor(() => expect(heard).toContain(TITLE));
  });

  it('offers to follow it from its settings', async () => {
    openDetail();

    await openSettings();

    expect(await screen.findByText('This title is not monitored')).toBeTruthy();
  });

  it('says so when TMDB knows no season of it', async () => {
    openDetail({ ledger: showLedger({ seasons: [] }) });

    expect(await screen.findByText('No season known')).toBeTruthy();
  });

  it('says so when its details cannot be read', async () => {
    openDetail({ answers: { 'GET /monitoring/show/126308/ledger': undefined } });

    expect(await screen.findByText("This title's details could not be loaded.")).toBeTruthy();
  });

  it('says so under a bar that draws the way back', async () => {
    openInBar(Response.json({ error: 'TMDB is down' }, { status: 502 }));

    expect(await screen.findByText('TMDB is down')).toBeTruthy();
  });

  it('is not followed because a film of the same number is', async () => {
    openDetail({ monitored: [followedShow({ kind: 'movie' })] });

    expect(await screen.findByRole('button', { name: 'Monitor' })).toBeTruthy();
  });

  it('waits to know if it is followed before it offers to follow it', async () => {
    let answer: ((titles: unknown) => void) | undefined;
    const titles = new Promise((resolve) => {
      answer = resolve;
    });
    openDetail({ answers: { 'GET /monitoring': () => titles } });

    await expect(
      screen.findByRole('button', { name: 'Monitor' }, { timeout: 150 }),
    ).rejects.toThrow();
    answer?.([]);

    expect(await screen.findByRole('button', { name: 'Monitor' })).toBeTruthy();
  });
});

describe('a show the library follows', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('says what the show runs to and how it airs', async () => {
    openDetail({ monitored: FOLLOWED });

    expect(await screen.findByText('2024 · 1 season · 10 episodes · Returning')).toBeTruthy();
  });

  it.each([
    [{ started: true, units: 3 }, 'Search started for 3 episodes.'],
    [{ started: true, units: 0 }, 'Search started.'],
    [{ started: false, reason: 'noIndexer' }, 'No indexer is active: add one under Indexers.'],
    [{ started: false, reason: 'unheard' }, 'The search did not start.'],
    [null, 'Search started.'],
  ])('says how a search of its gaps went: %o', async (search, said) => {
    openDetail({ monitored: FOLLOWED, answers: { [TITLE]: { ...followedShow(), search } } });

    press(await screen.findByRole('button', { name: 'Search the 3 gaps' }));

    expect(await screen.findByText(said)).toBeTruthy();
  });

  it('stops following it once the admin confirms', async () => {
    const heard = openDetail({ monitored: FOLLOWED });

    press(await screen.findByRole('button', { name: 'Followed' }));
    await screen.findByText('Stop monitoring "Shogun"?');
    press(screen.getByRole('button', { name: 'Stop monitoring' }));

    await waitFor(() => expect(heard).toContain('DELETE /monitoring/show/126308'));
  });

  it('applies a preset once the admin confirms', async () => {
    const sent: unknown[] = [];
    const answer = (body: unknown) => {
      sent.push(body);
      return followedShow();
    };
    openDetail({ monitored: FOLLOWED, answers: { [TITLE]: answer } });
    await openSettings();
    press(await screen.findByRole('combobox', { name: /^Monitored episodes/ }));
    press(screen.getByRole('option', { name: 'Every episode' }));

    press(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText('Apply "Every episode"?');
    press(screen.getAllByRole('button', { name: 'Apply' }).at(-1) ?? document.body);

    await waitFor(() => expect(sent).toEqual([{ preset: 'all', monitorSpecials: false }]));
  });
});

describe('a film the library follows', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  const DUNE = followedShow({
    kind: 'movie',
    tmdbId: 438631,
    title: 'Dune',
    seasons: [],
    airStatus: 'Released',
    missing: 0,
  });

  it('says its year and that it is out', async () => {
    openDetail({ kind: 'movie', ledger: FILM_LEDGER, monitored: [DUNE] });

    expect(await screen.findByText('2021 · Released')).toBeTruthy();
  });

  it('offers to choose when it counts as available', async () => {
    openDetail({ kind: 'movie', ledger: FILM_LEDGER, monitored: [DUNE] });

    await openSettings();

    expect(await screen.findByRole('combobox', { name: /^Available from/ })).toBeTruthy();
  });
});

describe('the way back from a followed title', () => {
  beforeEach(() => {
    windowWidth(390);
  });

  it('leads to the library from its own header', async () => {
    openDetail();

    const back = await screen.findByRole('link', { name: 'Library' });

    expect(back.getAttribute('href')).toBe('/admin/monitoring');
  });

  it('is left to a shell that draws it in its bar', async () => {
    openInBar();

    await screen.findByText('Seasons');

    expect(screen.queryByRole('link', { name: 'Library' })).toBeNull();
  });
});
