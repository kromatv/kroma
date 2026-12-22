// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { declared } from '@kromatv/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RankingPreview } from './ranking-preview.component';
import { evaluation, profile } from './rules.fixtures';
import type { QualityId } from './rules-schemas';
import { onStage } from './stage.fixture';

const TEST = 'POST /acquisition/rules/test';

const answering = (quality: QualityId): Answers => ({
  [TEST]: {
    facts: { name: 'x', languages: { original: false, explicit: [] }, revision: 1 },
    profiles: [
      {
        profileId: 'default',
        profileName: 'Main',
        evaluation: {
          ...evaluation(quality, 0),
          formats: [{ id: 'hevc', name: 'HEVC', score: 400 }],
        },
      },
    ],
  },
});

describe('the order a quality profile puts sample releases in', () => {
  it('numbers them, with the score this profile gives', async () => {
    onStage(<RankingPreview profile={profile()} />, answering('webdl-1080p'));

    expect(await screen.findByText('5')).toBeTruthy();
    expect(screen.getAllByText('+400')).toHaveLength(5);
    expect(screen.getAllByText('WEB-DL 1080p')).toHaveLength(5);
  });

  it('gives no number to a quality the profile refuses, and dims it', async () => {
    onStage(<RankingPreview profile={profile()} />, answering('cam'));

    const dashes = await screen.findAllByText('-');

    expect(dashes).toHaveLength(5);
    const name = screen.getByText('Serie.S01E01.1080p.WEB-DL.x264-GRP');
    expect(declared(name, 'color')).toBe(
      declared(screen.getByText('acq.rankingPreviewHint'), 'color'),
    );
  });

  it('goes away when the samples cannot be tried', async () => {
    onStage(<RankingPreview profile={profile()} />);
    expect(screen.getByText('acq.rankingPreview')).toBeTruthy();

    await waitFor(() => expect(screen.queryByText('acq.rankingPreview')).toBeNull());
  });
});
