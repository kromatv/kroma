import { describe, expect, it } from 'vitest';
import { movingAvatar } from './avatars';

describe('movingAvatar', () => {
  it.each([
    ['/api/avatars/wave.webp', '/api/avatars/wave.avif'],
    [
      'https://kroma.test/api/avatars/ice-cream.webp?w=160',
      'https://kroma.test/api/avatars/ice-cream.avif',
    ],
  ])('finds the one that moves beside %s', (still, moving) => {
    expect(movingAvatar(still)).toBe(moving);
  });

  it.each([null, undefined, '', '/api/images/abc.webp', 'https://kroma.test/me.webp'])(
    'has none for %s',
    (photo) => {
      expect(movingAvatar(photo)).toBeNull();
    },
  );
});
