import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n/i18n';
import { avatarShelves, avatarWorn } from './avatar-shelves';

const ROWS = [
  {
    id: 'hello',
    avatars: [
      { id: 'wave', url: '/api/avatars/wave.webp' },
      { id: 'hug', url: '/api/avatars/hug.webp' },
    ],
  },
  { id: 'winter', avatars: [{ id: 'snowball', url: '/api/avatars/snowball.webp' }] },
];

const t = createTranslator('en');
const resolve = (path: string) => `https://kroma.test${path}?w=160`;

describe('avatarShelves', () => {
  it('titles a row, numbers what is on it, and finds the picture that moves', () => {
    const [hello] = avatarShelves(ROWS, { t, resolve });

    expect(hello?.title).toBe('Say hello');
    expect(hello?.avatars[1]).toEqual({
      id: 'hug',
      label: 'Say hello, 2',
      url: '/api/avatars/hug.webp',
      src: 'https://kroma.test/api/avatars/hug.webp?w=160',
      motion: 'https://kroma.test/api/avatars/hug.avif',
    });
  });

  it('still offers a row it has no title for', () => {
    const [, winter] = avatarShelves(ROWS, { t, resolve });

    expect(winter?.title).toBe('Choose an avatar');
    expect(winter?.avatars.map(({ label }) => label)).toEqual(['Choose an avatar, 1']);
  });
});

describe('avatarWorn', () => {
  it.each([
    ['/api/avatars/hug.webp', 'hug'],
    ['/api/images/me.webp', null],
    [null, null],
    [undefined, null],
  ])('reads %s as %s', (url, worn) => {
    expect(avatarWorn(ROWS, url)).toBe(worn);
  });
});
