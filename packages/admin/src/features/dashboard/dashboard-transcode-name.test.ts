import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { transcodeName } from '#admin/features/dashboard/dashboard-transcode-name';

describe('the name of a conversion', () => {
  it.each([
    ['the film', { title: 'Heat' }, 'Heat'],
    [
      'the series and its episode',
      { title: 'Pilot', showTitle: 'Lost', season: 1, episode: 2 },
      'Lost · S1 E2',
    ],
    ['the series alone, of an episode with no number', { showTitle: 'Lost', season: 1 }, 'Lost'],
    ['the series alone, of an episode with no season', { showTitle: 'Lost', episode: 2 }, 'Lost'],
    ['no title where the server knows none', {}, 'Unknown title'],
  ])('is %s', (_, session, name) => {
    expect(transcodeName(session, createTranslator('en'))).toBe(name);
  });
});
