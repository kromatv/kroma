// @vitest-environment jsdom
import { windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { JudgedFile } from './judgement-schemas';
import { goalOf, type QualityGoal } from './quality-target';
import { evaluation, profile } from './rules.fixtures';
import { onStage } from './stage.fixture';
import { TitleFilesTable } from './title-files-table.component';

const EPISODE: JudgedFile = {
  fileId: 'f1',
  relPath: 'Shogun/Season 01/Shogun - E07.mkv',
  season: 1,
  episode: 7,
  release: 'Shogun.S01E07.720p',
  evaluation: evaluation('webdl-720p', 2),
  belowTarget: true,
};

const GOAL = goalOf(profile({ upgradeUntilScore: 100 }), [{ id: 'hevc', name: 'HEVC' }]);

const list = (file: Partial<JudgedFile> = {}, goal: QualityGoal | null = GOAL) =>
  onStage(<TitleFilesTable kind="show" files={[{ ...EPISODE, ...file }]} goal={goal} />);

const LOWER = 'acq.short.lower {"have":"720p","goal":"1080p"}';
const MISSING = 'acq.short.missing {"formats":"HEVC"}';

beforeEach(() => windowWidth(1200));

afterEach(() => windowWidth(0));

describe('the files of a title', () => {
  it('say so when the library holds none', () => {
    onStage(<TitleFilesTable kind="movie" files={[]} goal={GOAL} />);

    expect(screen.getByText('acq.titleNoFiles')).toBeTruthy();
  });

  it('are named by their file, with the release they came from', () => {
    list();

    expect(screen.getByText('Shogun - E07.mkv')).toBeTruthy();
    expect(screen.getByText('Shogun.S01E07.720p')).toBeTruthy();
  });

  it('are named by their id when the path is unknown', () => {
    list({ relPath: null });

    expect(screen.getByText('f1')).toBeTruthy();
  });

  it('have an episode column for a show', () => {
    list();

    expect(screen.getByRole('columnheader', { name: 'requests.colEpisode' })).toBeTruthy();
    expect(screen.getByText('S01E07')).toBeTruthy();
  });

  it('have no episode column for a film', () => {
    onStage(<TitleFilesTable kind="movie" files={[EPISODE]} goal={GOAL} />);

    expect(screen.queryByRole('columnheader', { name: 'requests.colEpisode' })).toBeNull();
    expect(screen.queryByText('S01E07')).toBeNull();
  });

  it.each([
    ['S01', { episode: null }],
    ['S01E07', { episodeEnd: 7 }],
    ['S01E07-E08', { episodeEnd: 8 }],
  ])('read %s from their numbers', (unit, numbers) => {
    list(numbers);

    expect(screen.getByText(unit)).toBeTruthy();
  });

  it('show only the formats that carry a score', () => {
    const formats = [
      { id: 'hevc', name: 'HEVC', score: 400 },
      { id: 'cam', name: 'CAM', score: -50 },
      { id: 'web', name: 'WEB', score: 0 },
    ];

    list({ evaluation: { ...evaluation('webdl-1080p', 1), formats } });

    expect(screen.getByText('HEVC')).toBeTruthy();
    expect(screen.getByText('CAM')).toBeTruthy();
    expect(screen.queryByText('WEB')).toBeNull();
  });
});

describe('the verdict on a file', () => {
  it('is that it reached its goal', () => {
    list({ belowTarget: false });

    expect(screen.getByText('acq.verdict.reached')).toBeTruthy();
    expect(screen.queryByText(/acq\.short/)).toBeNull();
  });

  it('is that it falls short, and by what, on one line', () => {
    list();

    expect(screen.getByText('acq.verdict.below')).toBeTruthy();
    expect(screen.getByText(`${LOWER} · ${MISSING}`)).toBeTruthy();
  });

  it('is that it stays when the profile never upgrades', () => {
    list({}, { kind: 'keep' });

    expect(screen.getByText('acq.verdict.kept')).toBeTruthy();
  });

  it('gives no reason while the goal is unknown', () => {
    list({}, null);

    expect(screen.getByText('acq.verdict.below')).toBeTruthy();
    expect(screen.queryByText(/acq\.short/)).toBeNull();
  });
});

describe('the files of a title on a narrow screen', () => {
  beforeEach(() => windowWidth(0));

  it('carry their episode under their name and not in a column', () => {
    list();

    expect(screen.queryByRole('columnheader', { name: 'requests.colEpisode' })).toBeNull();
    expect(screen.getByText('S01E07')).toBeTruthy();
  });

  it('give each reason a line of its own', () => {
    list();

    expect(screen.getByText(LOWER)).toBeTruthy();
    expect(screen.getByText(MISSING)).toBeTruthy();
  });
});
