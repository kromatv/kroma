import { expect, it } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { heldTitle } from './held-title';

it('names the title on disk with what Play starts', () => {
  const playable = mediaItem();

  expect(heldTitle({ localId: 'm1', playable })).toEqual({ id: 'm1', playable });
});

it.each([
  ['the library does not know', { localId: null, playable: mediaItem() }],
  ['has no file to play yet', { localId: 'sh1', playable: null }],
])('holds nothing of a title that %s', (_, view) => {
  expect(heldTitle(view)).toBeNull();
});
