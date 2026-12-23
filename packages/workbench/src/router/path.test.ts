import { describe, expect, it } from 'vitest';
import { locationInPath, pathAt } from './path';

const read = (address: string, prefix = '/') =>
  locationInPath(prefix, new URL(address, 'http://localhost'));

describe('locationInPath', () => {
  it('reads a story and its view', () => {
    expect(read('/story/atoms%2Fbutton/scene-1?shot')).toEqual({
      story: 'atoms/button',
      view: 'scene:1',
      shot: true,
    });
  });

  it('reads an article and its section off the root', () => {
    expect(read('/design%20tokens#the%20grid')).toEqual({
      page: 'design tokens',
      section: 'the grid',
      shot: false,
    });
    expect(read('/icons?shot')).toEqual({ page: 'icons', shot: true });
  });

  it('reads only what sits under its prefix', () => {
    expect(read('/kit/icons', '/kit/')).toMatchObject({ page: 'icons' });
    expect(read('/other/story/button', '/kit/')).toEqual({ shot: false });
  });

  it('falls back to the query for a path it did not write', () => {
    expect(read('/story?story=card')).toMatchObject({ story: 'card' });
    expect(read('/icons?story=card')).toEqual({ story: 'card', shot: false });
    expect(read('/a/b?story=card')).toEqual({ story: 'card', shot: false });
    expect(read('/')).toEqual({ shot: false });
  });
});

describe('pathAt', () => {
  it('writes a story, and its view only when it is not the preview', () => {
    expect(pathAt('/', { story: 'atoms/button' }, '')).toBe('/story/atoms%2Fbutton');
    expect(pathAt('/kit/', { story: 'button', view: 'scene:1' }, '?shot')).toBe(
      '/kit/story/button/scene-1?shot',
    );
    expect(pathAt('/', { story: 'button', view: 'preview' }, '?shot')).toBe('/story/button?shot');
  });

  it('writes an article, its section after the query', () => {
    expect(pathAt('/', { page: 'design tokens' }, '?a=1')).toBe('/design%20tokens?a=1');
    expect(pathAt('/', { page: 'icons', section: 'the grid' }, '?a=1')).toBe(
      '/icons?a=1#the%20grid',
    );
  });

  it('has no address for a location naming nothing', () => {
    expect(pathAt('/', { view: 'matrix' }, '')).toBeNull();
  });
});
