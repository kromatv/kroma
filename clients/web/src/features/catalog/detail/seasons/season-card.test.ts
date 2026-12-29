import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { heldSeason, wantedSeason } from '#web/features/catalog/detail/title-stage.fixture';
import { episodesLabel, isPartial, seasonCardTone } from './season-card';

const t: Translate = (key: string, vars?: Record<string, unknown>) =>
  vars ? `${key}:${Object.values(vars).join(',')}` : key;

const partial = wantedSeason(1, { episodeCount: 8, episodesAvailable: 3 });

describe('the tone of the card of a season', () => {
  it.each([
    ['none of it is here', 'normal', { season: wantedSeason(1), canRequest: true }],
    ['some of it is here', 'partial', { season: partial, canRequest: true }],
    ['the viewer may not ask', 'locked', { season: partial, canRequest: false }],
    [
      'it is asked for already',
      'locked',
      { season: wantedSeason(1, { requested: true }), canRequest: true },
    ],
    ['it is all here', 'locked', { season: heldSeason(1), canRequest: true }],
  ])('when %s is %s', (_, tone, viewed) => {
    expect(seasonCardTone(viewed)).toBe(tone);
  });
});

it('counts a season as partial only while some of it is still missing', () => {
  expect(isPartial(partial)).toBe(true);
  expect(isPartial(wantedSeason(1, { episodesAvailable: 1 }))).toBe(true);
  expect(isPartial(wantedSeason(1))).toBe(false);
  expect(isPartial(heldSeason(1))).toBe(false);
});

it('says how many episodes are here out of all of them, or how many there are', () => {
  expect(episodesLabel(t, partial)).toBe('discover.episodesPartial:3,8');
  expect(episodesLabel(t, wantedSeason(1))).toBe('content.episodeCount:2');
});
