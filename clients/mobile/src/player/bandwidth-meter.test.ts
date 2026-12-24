import { MediaItem } from '@kromatv/client/media';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import { BandwidthMeter, bytesPerSecond } from './bandwidth-meter';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const WEIGHT = 125_000;

const file = (id: string, size: number | null) => ({
  id,
  path: `/${id}.mkv`,
  size,
  container: 'mkv',
  durationMs: null,
  probed: true,
  video: null,
  audio: null,
  audioTracks: [],
  subtitles: [],
  relPath: null,
});

const film = (fields: object) =>
  MediaItem.parse({ ...movie([]), durationMs: 10_000, defaultFileId: 'b', ...fields });

describe('the bandwidth of a film', () => {
  it('says nothing until the buffer had time to grow', () => {
    const meter = new BandwidthMeter();

    const first = meter.read(0, WEIGHT);
    vi.advanceTimersByTime(199);
    const second = meter.read(10, WEIGHT);

    expect([first, second]).toEqual([0, 0]);
  });

  it('is what the buffer gained since the last reading', () => {
    const meter = new BandwidthMeter();
    meter.read(10, WEIGHT);

    vi.advanceTimersByTime(2000);

    expect(meter.read(20, WEIGHT)).toBe(5);
  });

  it('leans on the readings before', () => {
    const meter = new BandwidthMeter();
    meter.read(0, WEIGHT);
    vi.advanceTimersByTime(1000);
    meter.read(10, WEIGHT);

    vi.advanceTimersByTime(1000);

    expect(meter.read(10, WEIGHT)).toBeCloseTo(6);
  });

  it('keeps a seek from passing for a download, ahead or back', () => {
    const ahead = new BandwidthMeter();
    const back = new BandwidthMeter();
    ahead.read(0, WEIGHT);
    back.read(5000, WEIGHT);

    vi.advanceTimersByTime(1000);

    expect(ahead.read(5000, WEIGHT)).toBe(50);
    expect(back.read(0, WEIGHT)).toBe(0);
  });
});

describe('the weight of a second of a film', () => {
  it('is the one of the file that plays, else of the first', () => {
    const files = [file('a', 1000), file('b', 5000)];

    expect(bytesPerSecond(film({ files }))).toBe(500);
    expect(bytesPerSecond(film({ files, defaultFileId: null }))).toBe(100);
  });

  it.each([
    ['no file', { files: [] }],
    ['no size', { files: [file('b', null)] }],
    ['no length', { files: [file('b', 5000)], durationMs: null }],
  ])('is unknown with %s', (_what, fields) => {
    expect(bytesPerSecond(film(fields))).toBeNull();
  });
});
