import { describe, expect, it } from 'vitest';
import { merge } from './location';

describe('merge', () => {
  it('leaves the article, and its section, for the story that opens', () => {
    expect(merge({ page: 'icons', section: 'grid' }, { story: 'button' })).toEqual({
      story: 'button',
      page: undefined,
      section: undefined,
    });
  });

  it('leaves the story, and its view, for the article that opens', () => {
    expect(merge({ story: 'button', view: 'matrix' }, { page: 'icons' })).toEqual({
      page: 'icons',
      story: undefined,
      view: undefined,
      section: undefined,
    });
  });

  it('drops a section with its article, unless the next one names its own', () => {
    const reading = { page: 'icons', section: 'grid' };

    expect(merge(reading, { page: 'tokens' }).section).toBeUndefined();
    expect(merge(reading, { page: 'tokens', section: 'radius' }).section).toBe('radius');
  });

  it('keeps the rest of the location when only a part of it moves', () => {
    expect(merge({ page: 'icons', section: 'grid' }, { page: 'icons' }).section).toBe('grid');
    expect(merge({ page: 'icons' }, { section: 'grid' })).toEqual({
      page: 'icons',
      section: 'grid',
    });
    expect(merge({ story: 'button', shot: true }, { view: 'matrix' })).toEqual({
      story: 'button',
      shot: true,
      view: 'matrix',
    });
  });
});
