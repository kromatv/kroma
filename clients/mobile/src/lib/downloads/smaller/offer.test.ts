import type { SmallDownload } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '../media-item.fixture';

const caps = vi.hoisted(() => ({ codecs: ['h264', 'av1'] }));
vi.mock('#mobile/player/caps', () => ({ streamingVideoCodecs: () => caps.codecs }));

const { smallerOffer } = await import('./offer');

const film = movie([]);

const clientSaying = (small: () => Promise<SmallDownload>) => {
  const asked = vi.fn(small);
  return { asked, client: fakeClient({ media: { download: { small: asked } } }) };
};

beforeEach(() => {
  vi.useFakeTimers();
  caps.codecs = ['h264', 'av1'];
});

describe('smallerOffer', () => {
  it('is what the server says, for the audio the download would keep', async () => {
    const offer = { offered: true, bytes: 7, minutes: 90 };
    const { client, asked } = clientSaying(async () => offer);

    const said = await smallerOffer(client, { item: film, audio: [1] });

    expect(said).toEqual(offer);
    expect(asked).toHaveBeenCalledWith(film.id, { audio: [1] });
  });

  it('is nothing on a phone whose chip does not decode AV1, without asking', async () => {
    caps.codecs = ['h264', 'hevc'];
    const { client, asked } = clientSaying(async () => ({ offered: true }));

    const said = await smallerOffer(client, { item: film, audio: null });

    expect(said).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it('is one made at once, on a phone that decodes no AV1 and says what it plays', async () => {
    caps.codecs = ['h264', 'hevc'];
    const offer = { offered: true, bytes: 7, now: true };
    const { client, asked } = clientSaying(async () => offer);

    const said = await smallerOffer(client, { item: film, audio: [1] }, ['h264', 'hevc']);

    expect(said).toEqual(offer);
    expect(asked).toHaveBeenCalledWith(film.id, { audio: [1], video: ['h264', 'hevc'] });
  });

  it('is nothing when the server would make one in AV1 for a phone that does not decode it', async () => {
    caps.codecs = ['h264'];
    const { client } = clientSaying(async () => ({ offered: true, bytes: 7 }));

    const said = await smallerOffer(client, { item: film, audio: null }, ['h264']);

    expect(said).toBeNull();
  });

  it.each([
    ['cannot make one', async () => ({ offered: false })],
    ['predates them', async () => Promise.reject(new Error('404'))],
  ])('is nothing when the server %s', async (_, small) => {
    const { client } = clientSaying(small);

    await expect(smallerOffer(client, { item: film, audio: null })).resolves.toBeNull();
  });

  it('stops waiting for a server that takes over two seconds', async () => {
    const { client } = clientSaying(() => new Promise(() => undefined));

    const said = smallerOffer(client, { item: film, audio: null });
    await vi.advanceTimersByTimeAsync(2000);

    await expect(said).resolves.toBeNull();
  });
});
