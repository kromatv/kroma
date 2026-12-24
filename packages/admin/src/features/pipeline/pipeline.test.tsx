// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import type { ElementRow, PipelineElements } from '@kromatv/client/pipeline';
import { KitProvider, Toaster } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleModalHosts } from '#admin/app/console-provider.component';
import { PipelineScreen } from '#admin/features/pipeline/pipeline.component';

afterEach(cleanup);

const inputHost = createInputTestHost();

const member = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

const DUNE: ElementRow = {
  id: 'i-dune',
  kind: 'film',
  title: 'Dune',
  poster: null,
  year: 2021,
  genre: 'Science fiction',
  durationMs: null,
  seasonCount: null,
  treatments: [
    { key: 'probe', status: 'done' },
    { key: 'storyboard', status: 'failed', error: 'ffmpeg exited with 1' },
  ],
  overall: 'failed',
};

const SEVERANCE: ElementRow = {
  ...DUNE,
  id: 's-sev',
  kind: 'series',
  title: 'Severance',
  year: null,
  genre: 'Drama',
  seasonCount: 2,
  treatments: [{ key: 'markers', status: 'running' }],
  overall: 'running',
  epStats: { episodes: 19, probed: 19, storyboarded: 12, markerSeasons: 1, seasons: 2 },
};

const ARRIVAL: ElementRow = {
  ...DUNE,
  id: 'i-arrival',
  title: 'Arrival',
  treatments: [{ key: 'probe', status: 'done' }],
  overall: 'ok',
};

const COUNTS = {
  total: 3,
  ok: 1,
  pending: 0,
  running: 1,
  failed: 1,
  film: 2,
  series: 1,
  episode: 0,
};

const page = (elements: readonly ElementRow[], pages = 1): PipelineElements => ({
  total: elements.length,
  page: 0,
  pages,
  counts: COUNTS,
  elements: [...elements],
});

const ATTENTION = 'GET /admin/pipeline/elements?status=attention&kind=all&page=0&limit=30';

const KEYBOARD = { entry: { physicalKeyboard: true } };

interface Board {
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
  width?: number;
}

function board({ answers = {}, permissions = ['settings.manage'], width = 1200 }: Board = {}) {
  windowWidth(width);
  const heard: string[] = [];
  const client = answeringClient(
    {
      [ATTENTION]: page([DUNE, SEVERANCE]),
      '/admin/pipeline/elements': page([]),
      'GET /admin/pipeline': { stages: [], paused: false },
      ...answers,
    },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client} user={member(permissions)}>
      <KitProvider config={KEYBOARD}>
        <PipelineScreen />
        <ConsoleModalHosts />
        <Toaster />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

async function pressNow(name: string) {
  const button = await screen.findByRole('button', { name });
  inputHost.clearPressGuard();
  fireEvent.click(button);
}

async function reprocessFirstRow() {
  const [first] = await screen.findAllByRole('button', { name: 'Reprocess this' });
  inputHost.clearPressGuard();
  if (first) {
    fireEvent.click(first);
  }
}

describe('the pipeline table', () => {
  it('opens on the titles that need action, with why', async () => {
    board();

    expect(await screen.findByText('Dune')).toBeTruthy();
    expect(screen.getByText('Failed: Previews')).toBeTruthy();
    expect(screen.getByText('In progress: Markers')).toBeTruthy();
    expect(screen.queryByText('Arrival')).toBeNull();
  });

  it('counts what it tracks and what needs action', async () => {
    board();
    await screen.findByText('Dune');

    expect(screen.getByText(/elements tracked/)).toBeTruthy();
    expect(screen.getByText(/need action/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Needs action/ }).textContent).toContain('2');
  });

  it('narrows to the titles up to date from their chip', async () => {
    board({
      answers: {
        'GET /admin/pipeline/elements?status=ok&kind=all&page=0&limit=30': page([ARRIVAL]),
      },
    });
    await screen.findByText('Dune');

    fireEvent.click(screen.getByRole('button', { name: /Up to date/ }));

    expect(await screen.findByText('Arrival')).toBeTruthy();
    expect(screen.queryByText('Dune')).toBeNull();
  });

  it('narrows to one kind of title from its chip', async () => {
    board({
      answers: {
        'GET /admin/pipeline/elements?status=attention&kind=series&page=0&limit=30': page([
          SEVERANCE,
        ]),
      },
    });
    await screen.findByText('Dune');

    fireEvent.click(screen.getByRole('button', { name: /Series/ }));

    expect(await screen.findByText('Severance')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Dune')).toBeNull());
  });

  it('keeps each title and its state on a phone, and opens it from its row', async () => {
    board({ width: 390 });

    fireEvent.click(await screen.findByText('Dune'));

    expect(await screen.findByText('ffmpeg exited with 1')).toBeTruthy();
    expect(screen.getByText('Failed: Previews')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reprocess this' })).toBeNull();
  });

  it('says so when no title matches', async () => {
    board({ answers: { [ATTENTION]: page([]) } });

    expect(await screen.findByText('No element matches this filter.')).toBeTruthy();
  });

  it('searches the titles once the typing pauses', async () => {
    board({
      answers: {
        'GET /admin/pipeline/elements?status=attention&kind=all&q=sev&page=0&limit=30': page([
          SEVERANCE,
        ]),
      },
    });
    await screen.findByText('Dune');

    fireEvent.change(screen.getByPlaceholderText('Search a movie, episode or show…'), {
      target: { value: ' sev ' },
    });

    expect(await screen.findByText('Severance')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Dune')).toBeNull());
  });

  it('turns to the next page and back', async () => {
    board({
      answers: {
        [ATTENTION]: page([DUNE], 2),
        'GET /admin/pipeline/elements?status=attention&kind=all&page=1&limit=30': page(
          [SEVERANCE],
          2,
        ),
      },
    });
    await screen.findByText('Dune');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Severance')).toBeTruthy();
    expect(screen.getByText(/^31–/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));

    expect(await screen.findByText('Dune')).toBeTruthy();
  });

  it('counts the rows but offers no pages to turn when they all fit one', async () => {
    board();

    await screen.findByText('Dune');

    expect(screen.getByText('1–2 / 2')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });
});

describe('pausing the pipeline', () => {
  it('holds every stage and says so', async () => {
    const heard = board({ answers: { 'POST /admin/pipeline/pause': { paused: true } } });

    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));

    expect(await screen.findByText('Pipeline paused')).toBeTruthy();
    expect(screen.getByText(/Background processing is paused/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
    expect(heard).toContain('POST /admin/pipeline/pause');
  });

  it('puts the switch back when the server refuses', async () => {
    board({
      answers: { 'POST /admin/pipeline/pause': Response.json({}, { status: 500 }) },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));

    expect(await screen.findByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(screen.queryByText(/Background processing is paused/)).toBeNull();
  });

  it('shows a pause another admin made', async () => {
    board({ answers: { 'GET /admin/pipeline': { stages: [], paused: true } } });

    expect(await screen.findByText(/Background processing is paused/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
  });

  it('lets the stages go again and says so', async () => {
    board({
      answers: {
        'GET /admin/pipeline': { stages: [], paused: true },
        'POST /admin/pipeline/pause': { paused: false },
      },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Resume' }));

    expect(await screen.findByText('Pipeline resumed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('offers no switch to an account that may not change the settings', async () => {
    board({ permissions: [] });
    await screen.findByText('Dune');

    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
  });
});

describe('the pipeline on a phone', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('keeps the search, the filter button and the pause on one line', async () => {
    board({ width: 390 });
    await screen.findByText('Dune');

    const search = screen.getByLabelText('Search a movie, episode or show…');
    const line = search.closest('div:has([aria-label="Filters"])');

    expect(line?.querySelector('[aria-label="Pause"]')).toBeTruthy();
    expect(getComputedStyle(line ?? document.body).flexDirection).toBe('row');
    expect(screen.queryByRole('button', { name: /Failed/ })).toBeNull();
  });
});

describe('a title in the pipeline', () => {
  it('opens on each treatment, with the error of one that failed', async () => {
    board();

    fireEvent.click(await screen.findByText('Dune'));

    expect(await screen.findByText('ffmpeg exited with 1')).toBeTruthy();
    expect(screen.getByText('2021 · Science fiction')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry this stage' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Run this stage now' })).toBeTruthy();
  });

  it('adds up the episodes behind a series', async () => {
    board();

    fireEvent.click(await screen.findByText('Severance'));

    expect(await screen.findByText('Episodes (aggregated)')).toBeTruthy();
    expect(screen.getByText(/19 episodes/)).toBeTruthy();
  });

  it('runs one failed stage again', async () => {
    const heard = board({ answers: { 'POST /admin/pipeline/element/retry': {} } });
    fireEvent.click(await screen.findByText('Dune'));

    await pressNow('Retry this stage');

    expect(await screen.findByText('Previews restarted')).toBeTruthy();
    expect(heard).toContain('POST /admin/pipeline/element/retry');
  });

  it('sends the whole title back through the pipeline', async () => {
    const heard = board({
      answers: { 'POST /admin/pipeline/subject/reprocess': { subjects: 1, stages: ['probe'] } },
    });
    fireEvent.click(await screen.findByText('Dune'));

    await pressNow('Reprocess this element');

    expect(await screen.findByText('“Dune” sent back through the pipeline')).toBeTruthy();
    expect(heard).toContain('POST /admin/pipeline/subject/reprocess');
  });

  it('says so when the server refuses', async () => {
    board({
      answers: { 'POST /admin/pipeline/subject/reprocess': Response.json({}, { status: 500 }) },
    });

    await reprocessFirstRow();

    expect(await screen.findByText('Something went wrong')).toBeTruthy();
  });

  it('does nothing for an account that may not change the settings', async () => {
    const heard = board({ permissions: [] });

    await reprocessFirstRow();

    expect(heard).not.toContain('POST /admin/pipeline/subject/reprocess');
  });
});
