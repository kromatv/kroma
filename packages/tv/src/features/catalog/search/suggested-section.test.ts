import type { CardSection } from '@kromatv/client/media';
import { expect, it } from 'vitest';
import { mediaCard } from '#tv/shared/media.fixtures';
import { suggestedSection } from './suggested-section';

const FILM: CardSection['items'][number] = { type: 'movie', item: mediaCard({ id: 'm1' }) };

const row = (id: string, items = [FILM]): CardSection => ({
  id,
  title: id,
  layout: 'rail',
  notes: {},
  arrivals: {},
  items,
});

it.each([
  ['what is picked for the viewer', [row('recent'), row('for-you')], 'for-you'],
  ['the first row where nothing is picked yet', [row('recent'), row('for-you', [])], 'recent'],
  ['the first row that holds a title', [row('recent', []), row('popular')], 'popular'],
  ['nothing on an empty server', [row('recent', [])], undefined],
])('suggests %s', (_what, sections, expected) => {
  const suggested = suggestedSection(sections);

  expect(suggested?.id).toBe(expected);
});
