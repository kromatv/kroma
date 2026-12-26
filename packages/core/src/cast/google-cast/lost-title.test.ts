import { KromaApiError } from '@kromatv/client';
import { describe, expect, it, vi } from 'vitest';
import type { GoogleCastMediaStatus } from './bridge';
import { LostTitle } from './lost-title';
import { castClient, mediaStatus } from './testing';

const NOTE = { itemId: 'it1', originSec: 597.5, audioIndex: 1, rung: 1 };
const PLAYING = mediaStatus({ note: NOTE, positionSec: 30 });

function lost(mine: string | null = 'it1') {
  const client = castClient();
  const title = new LostTitle({ client, mine: () => mine, now: () => 1000 });
  return { client, title };
}

describe('a title this device had put on a TV', () => {
  it('is found by the note on the TV', async () => {
    const { title } = lost();

    expect(await title.find(PLAYING)).toMatchObject({
      item: { id: 'it1' },
      originSec: 597.5,
      rung: 1,
      playedAt: 1000,
    });
  });

  it('is found once', async () => {
    const { title, client } = lost();
    const first = title.find(PLAYING);

    expect(await title.find(PLAYING)).toBeNull();
    expect(await first).not.toBeNull();
    expect(client.media.item).toHaveBeenCalledOnce();
  });

  it.each<[string, GoogleCastMediaStatus | null]>([
    ['the TV holds nothing', null],
    ['the TV has stopped', mediaStatus({ note: NOTE, state: 'idle' })],
    ['its load left no note', mediaStatus()],
  ])('is not looked for while %s', async (_when, media) => {
    const { title, client } = lost();

    expect(await title.find(media)).toBeNull();
    expect(client.media.item).not.toHaveBeenCalled();
    expect(await title.find(PLAYING)).not.toBeNull();
  });

  it('is left alone when another device put it there', async () => {
    expect(await lost('it2').title.find(PLAYING)).toBeNull();
    expect(await lost(null).title.find(PLAYING)).toBeNull();
  });

  it('is not looked for once this device casts again', async () => {
    const { title } = lost();

    title.forget();

    expect(await title.find(PLAYING)).toBeNull();
  });

  it('is asked for again after the server was out of reach, not after it was deleted', async () => {
    const { title, client } = lost();
    vi.mocked(client.media.item)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new KromaApiError(404, 'gone'));

    await title.find(PLAYING);
    await title.find(PLAYING);
    await title.find(PLAYING);

    expect(client.media.item).toHaveBeenCalledTimes(2);
  });
});
