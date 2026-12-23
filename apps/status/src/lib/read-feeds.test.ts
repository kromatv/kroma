import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedReader, readFeed } from '#status/lib/read-feeds';
import { NOON, servedFeed } from '#status/test-support';

const answer = (body: string) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)));

const relayOf = async (reading: ReturnType<ReturnType<typeof feedReader>>) => {
  const { services } = await reading;
  return services.find(({ id }) => id === 'relay')?.state;
};

describe('readFeed', () => {
  it('reads what a watcher serves', async () => {
    answer(JSON.stringify(servedFeed()));

    expect(await readFeed('https://a.test/feed.json')).toEqual(servedFeed());
  });

  it('answers null for something that is not a feed', async () => {
    answer(JSON.stringify({ watcher: 'nobody' }));

    expect(await readFeed('https://a.test/feed.json')).toBeNull();

    answer('<!doctype html>');

    expect(await readFeed('https://a.test/feed.json')).toBeNull();
  });

  it('answers null when nothing comes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('no network')));

    expect(await readFeed('https://a.test/feed.json')).toBeNull();
  });
});

describe('feedReader', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOON * 1000 });
  });

  it('asks both watchers and goes by the clock of the later one', async () => {
    const read = vi.fn((address: string) =>
      Promise.resolve(
        address.includes('edge') ? servedFeed({ now: NOON + 70 }) : servedFeed({ watcher: 'host' }),
      ),
    );

    const picture = await feedReader(read)();

    expect(read.mock.calls.flat()).toEqual([
      'https://status-edge.kroma.tv/feed.json',
      'https://status-host.kroma.tv/feed.json',
    ]);
    expect(picture.now).toBe(NOON + 70);
  });

  it('keeps the last feed of a watcher that stops answering until it is five minutes old', async () => {
    const read = vi.fn().mockResolvedValueOnce(servedFeed()).mockResolvedValue(null);
    const reader = feedReader(read);

    expect(await relayOf(reader())).toBe('well');

    vi.setSystemTime((NOON + 200) * 1000);

    expect(await relayOf(reader())).toBe('well');

    vi.setSystemTime((NOON + 300) * 1000);

    expect(await relayOf(reader())).toBe('unknown');
  });

  it('goes by the reader’s own clock when no watcher ever answered', async () => {
    const picture = await feedReader(() => Promise.resolve(null))();

    expect(picture).toMatchObject({ now: NOON, checkedAt: null });
  });
});
