// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Facts } from './judgement-schemas';
import { RulesFacts } from './rules-facts.component';
import { onStage } from './stage.fixture';

const BARE: Facts = {
  name: 'Film',
  hdr: [],
  languages: { original: false, explicit: [] },
  subtitles: [],
  audio: [],
  revision: 1,
  flags: [],
};

const FULL: Facts = {
  name: 'Film.2024.2160p.BluRay.HEVC-GRP',
  group: 'GRP',
  edition: 'Extended',
  resolution: 'R2160',
  source: 'BluRay',
  codec: 'Hevc',
  hdr: ['hdr10', 'dolbyVision'],
  languages: { original: true, explicit: ['fr-FR'] },
  subtitles: ['en', 'fr'],
  audio: [{ codec: 'trueHd', channels: 8, language: 'en' }, { channels: 2 }, {}],
  sizeBytes: 2_147_483_648,
  revision: 2,
  flags: ['freeleech'],
};

describe('what the rules read in a release name', () => {
  it('is shown fact by fact', () => {
    onStage(<RulesFacts facts={FULL} />);

    for (const read of [
      '2160p',
      'Blu-ray',
      'HDR10, Dolby Vision',
      'GRP',
      'Extended',
      'acq.factOriginal, fr-FR',
      'en, fr',
      'trueHd 8 en · 2',
      'acq.flag.freeleech',
      'v2',
    ]) {
      expect(screen.getByText(read)).toBeTruthy();
    }
  });

  it('leaves out what the name does not say', () => {
    onStage(<RulesFacts facts={BARE} />);

    expect(document.body.textContent).toBe('');
  });
});
