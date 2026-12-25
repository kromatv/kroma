// @vitest-environment jsdom

import type { TorrentAnalysis } from '@kromatv/module-acquisition/schemas';
import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aFile } from './contents.fixture';
import type { GrabTarget } from './grab-target';
import { aCandidate, candidatesOf } from './manual-grab.fixture';
import { TargetStep } from './manual-grab-target.component';
import { fill, open, press } from './module-stage.fixture';

const UNSETTLED: GrabTarget = {
  kind: 'movie',
  tmdbId: null,
  title: 'Dune',
  year: '2021',
  season: '',
  episode: '',
};

const LINKED: GrabTarget = { ...UNSETTLED, tmdbId: 438631 };

const FILM: TorrentAnalysis = { kind: 'movie', seasons: [], files: [aFile()] };

interface StepOptions {
  target?: Partial<GrabTarget>;
  releaseTitle?: string;
  analysis?: TorrentAnalysis;
  analyzing?: boolean;
  error?: string;
  answers?: Answers;
}

async function step({ target, answers, ...rest }: StepOptions = {}) {
  const said: unknown[] = [];
  const host = await open(
    <TargetStep
      releaseTitle={rest.releaseTitle ?? 'Dune.2021.1080p'}
      target={{ ...UNSETTLED, ...target }}
      onTargetChange={(next) => said.push(next)}
      reading={{
        analysis: rest.analysis ?? null,
        analyzing: rest.analyzing ?? false,
        error: rest.error ?? null,
      }}
      onRetry={() => said.push('retried')}
    />,
    { answers },
  );
  return { said, asked: host.requests.map(({ route }) => route) };
}

afterEach(cleanup);

describe('which title a grab is for', () => {
  it('looks up the parsed title in its year, and takes the one picked', async () => {
    const { said, asked } = await step({
      answers: {
        'GET /downloads/candidates?q=Dune&kind=movie&year=2021': candidatesOf([aCandidate()]),
      },
    });

    await press('downloads.linkPick');

    expect(asked).toEqual(['GET /downloads/candidates?q=Dune&kind=movie&year=2021']);
    expect(said).toEqual([LINKED]);
  });

  it('drops the year when the picked title has none', async () => {
    const { said } = await step({
      target: { year: '' },
      answers: {
        'GET /downloads/candidates?q=Dune&kind=movie': candidatesOf([aCandidate({ year: null })]),
      },
    });

    await press('downloads.linkPick');

    expect(said).toEqual([{ ...LINKED, year: '' }]);
  });

  it('looks up the release name when no title was read in it', async () => {
    const { asked } = await step({ target: { title: '', year: '' } });

    expect(asked).toEqual(['GET /downloads/candidates?q=Dune.2021.1080p&kind=movie']);
  });

  it('names the title it is linked to, and lets it go', async () => {
    const { said } = await step({ target: LINKED });

    await press('manual.unlink');

    expect(screen.getByText('Dune (2021)')).toBeTruthy();
    expect(screen.queryByLabelText('downloads.linkSearch')).toBeNull();
    expect(said).toEqual([UNSETTLED]);
  });

  it('names a linked title that has no year by its title alone', async () => {
    await step({ target: { ...LINKED, year: '' } });

    expect(screen.getByText('Dune')).toBeTruthy();
  });
});

describe('what the files say while the title is settled', () => {
  it('says they are being read', async () => {
    await step({ analyzing: true });

    expect(screen.getByText('manual.analyzing')).toBeTruthy();
  });

  it('offers to read them again after a failure', async () => {
    const { said } = await step({ error: 'no peers' });

    await press('manual.analyze');

    expect(screen.getByText('manual.contentUnknown')).toBeTruthy();
    expect(said).toEqual(['retried']);
  });

  it('says nothing about them otherwise', async () => {
    await step({ analysis: FILM });

    expect(screen.queryByText('manual.analyzing')).toBeNull();
    expect(screen.queryByText('manual.contentUnknown')).toBeNull();
  });
});

describe('saying by hand what a torrent is', () => {
  it('is not asked once the files said it', async () => {
    await step({ analysis: FILM });

    expect(screen.queryByText('manual.shapeLabel')).toBeNull();
  });

  it.each([
    ['before the files are read', undefined],
    ['when the files say nothing', { kind: 'unknown', seasons: [], files: [] }],
  ])('is offered %s', async (_when, analysis) => {
    const { said } = await step({ analysis });

    await press('manual.kindSeason');

    expect(said).toEqual([{ ...UNSETTLED, kind: 'season' }]);
  });

  it('says which of the three it is taken for', async () => {
    await step({ target: { kind: 'season' } });

    const pressed = ['Movie', 'Season', 'Episode'].map((kind) =>
      screen.getByLabelText(`manual.kind${kind}`).getAttribute('aria-pressed'),
    );

    expect(pressed).toEqual(['false', 'true', 'false']);
  });

  it('asks a film for no number', async () => {
    await step();

    expect(screen.queryByLabelText('manual.season')).toBeNull();
    expect(screen.queryByLabelText('manual.episode')).toBeNull();
  });

  it('asks a season for its number alone', async () => {
    const { said } = await step({ target: { kind: 'season' } });

    fill('manual.season', '2');

    expect(screen.queryByLabelText('manual.episode')).toBeNull();
    expect(said).toEqual([{ ...UNSETTLED, kind: 'season', season: '2' }]);
  });

  it('asks an episode for both numbers', async () => {
    const { said } = await step({ target: { kind: 'episode', season: '2' } });

    fill('manual.episode', '3');

    expect(said).toEqual([{ ...UNSETTLED, kind: 'episode', season: '2', episode: '3' }]);
  });
});
