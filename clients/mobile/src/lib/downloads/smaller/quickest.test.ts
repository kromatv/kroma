import { createRoute, KromaApiError } from '@kromatv/client';
import type { SmallDownload } from '@kromatv/client/media';
import { MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { movie } from '../media-item.fixture';
import { TransferInterrupted } from '../transfer-hooks';
import { isSmallerQuicker } from './quickest';

const HOME = 'http://192.168.1.20:4040';
const AWAY = 'https://attic.example';
const GB = 1_000_000_000;

const file = { ...movie([]), id: 'f1', size: 3 * GB, relPath: null, probed: true };
const film = MediaItem.parse({ ...movie([]), files: [file] });

function asked(from: string, answer: SmallDownload | Error, item = film) {
  const small = vi.fn(async () => {
    if (answer instanceof Error) {
      throw answer;
    }
    return answer;
  });
  const client = { ...fakeClient({ media: { download: { small } } }), route: createRoute(from) };
  const said = isSmallerQuicker(client, { item, audio: [1], size: 'small' }, ['hevc']);
  return { said, small };
}

const lighter = (bytes: number): SmallDownload => ({ offered: true, now: true, bytes });

describe('isSmallerQuicker', () => {
  it('is so away from home, for the audio kept and the codecs this phone plays', async () => {
    const { said, small } = asked(AWAY, lighter(2 * GB));

    await expect(said).resolves.toBe(true);
    expect(small).toHaveBeenCalledWith(film.id, { audio: [1], video: ['hevc'] });
  });

  it.each([
    ['the original weighs a little more', 2 * GB, false],
    ['the original weighs twice as much', 1.5 * GB, true],
  ])('goes by the weight at home: %s', async (_what, bytes, isQuicker) => {
    const { said } = asked(HOME, lighter(bytes));

    await expect(said).resolves.toBe(isQuicker);
  });

  it('is not at home for a title nobody weighed', async () => {
    const { said } = asked(HOME, lighter(1), movie([]));

    await expect(said).resolves.toBe(false);
  });

  it.each([
    ['makes none', { offered: false }],
    ['makes it at night', { offered: true, bytes: GB, minutes: 200 }],
    ['fails', new KromaApiError(500, 'no', null)],
  ])('is not where the server %s', async (_what, answer) => {
    const { said } = asked(AWAY, answer);

    await expect(said).resolves.toBe(false);
  });

  it('is asked again later when the server is out of reach', async () => {
    const { said } = asked(AWAY, new TypeError('Network request failed'));

    await expect(said).rejects.toBeInstanceOf(TransferInterrupted);
  });
});
