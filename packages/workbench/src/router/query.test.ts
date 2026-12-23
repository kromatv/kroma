import { describe, expect, it } from 'vitest';
import { locationInQuery, queryAt } from './query';

describe('locationInQuery', () => {
  it('reads the story, its view and the screenshot flag', () => {
    expect(locationInQuery('?story=button&view=scene-2&shot')).toEqual({
      story: 'button',
      view: 'scene:2',
      shot: true,
    });
  });

  it('names nothing for a query that is not its own', () => {
    expect(locationInQuery('?q=button')).toEqual({ shot: false });
    expect(locationInQuery('?story=')).toEqual({ story: '', shot: false });
  });
});

describe('queryAt', () => {
  it('writes the story and its view', () => {
    expect(queryAt({ story: 'button', view: 'matrix' }, '')).toBe(
      '?workbench=&story=button&view=matrix',
    );
  });

  it('spells the preview by leaving the view out', () => {
    expect(queryAt({ view: 'preview' }, '?story=button&view=matrix')).toBe(
      '?story=button&workbench=',
    );
  });

  it('keeps what the navigation did not name', () => {
    expect(queryAt({}, '?lang=fr&story=button&view=matrix')).toBe(
      '?lang=fr&story=button&view=matrix&workbench=',
    );
  });
});
