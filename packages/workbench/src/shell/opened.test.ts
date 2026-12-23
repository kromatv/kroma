import { describe, expect, it } from 'vitest';
import type { StoryEntry } from '../discovery/entry';
import type { Page } from '../page/page';
import { openedAt } from './opened';

const component = (id: string): StoryEntry => ({
  id,
  name: id,
  group: 'Actions',
  tier: 'Atoms',
  ready: () => undefined,
  load: () => Promise.reject(new Error('never fetched')),
  subscribe: () => () => undefined,
});

const article = (id: string): Page => ({
  id,
  title: id,
  group: 'Guides',
  path: `guides/${id}.page.mdx`,
  content: () => null,
});

const BUTTON = component('button');
const CARD = component('card');
const INSTALLING = article('installing');
const TOKENS = article('tokens');
const LIBRARY = { entries: [BUTTON, CARD], pages: [INSTALLING, TOKENS] };

describe('openedAt', () => {
  it('opens the first article at an address naming nothing', () => {
    expect(openedAt({}, LIBRARY)).toEqual({ entry: BUTTON, page: INSTALLING, view: 'preview' });
  });

  it('opens the first component where the library has no article', () => {
    expect(openedAt({}, { entries: [BUTTON, CARD] })).toEqual({ entry: BUTTON, view: 'preview' });
  });

  it('opens the component the address names, in the view it names', () => {
    expect(openedAt({ story: 'card', view: 'matrix' }, LIBRARY)).toEqual({
      entry: CARD,
      view: 'matrix',
    });
  });

  it('opens the article the address names', () => {
    expect(openedAt({ page: 'tokens' }, LIBRARY)?.page).toBe(TOKENS);
  });

  it('opens the first component when what the address names is gone', () => {
    expect(openedAt({ story: 'moved' }, LIBRARY)).toEqual({ entry: BUTTON, view: 'preview' });
    expect(openedAt({ page: 'moved' }, LIBRARY)).toEqual({ entry: BUTTON, view: 'preview' });
  });

  it('opens nothing in a library with no component', () => {
    expect(openedAt({ page: 'tokens' }, { entries: [], pages: [TOKENS] })).toBeNull();
  });
});
