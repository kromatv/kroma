import { describe, expect, it } from 'vitest';
import { linkOf } from '#tv/shared/together/app-link';

describe('linkOf', () => {
  it.each([
    ['/movies/ab12', { type: 'movie', id: 'ab12' }],
    ['/shows/cd34?season=2', { type: 'show', id: 'cd34' }],
    ['/together/r1', { type: 'room', id: 'r1' }],
  ])('reads %s', (href, link) => {
    expect(linkOf(href)).toEqual(link);
  });

  it.each(['/movies/', '/together/', '/requests', '/admin/movies/ab12'])(
    'is nothing for %s',
    (href) => {
      expect(linkOf(href)).toBeNull();
    },
  );
});
