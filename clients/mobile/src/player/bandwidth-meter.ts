import type { MediaItem } from '@kromatv/client/media';

const SHORTEST_SAMPLE_SEC = 0.2;
const MOST_BUFFERED_PER_SEC = 50;
const NEW_SAMPLE_WEIGHT = 0.4;

const BITS_PER_BYTE = 8;
const BITS_PER_MEGABIT = 1e6;

/** The average bytes a second of `item` weighs, null when its file or its length
 * is unknown. */
export function bytesPerSecond({
  files,
  defaultFileId,
  durationMs,
}: Pick<MediaItem, 'files' | 'defaultFileId' | 'durationMs'>): number | null {
  const file = files.find(({ id }) => id === defaultFileId) ?? files[0];
  return file?.size && durationMs ? file.size / (durationMs / 1000) : null;
}

/** Estimates the megabits a second a film downloads at, from how fast its
 * buffer grows: iOS gives JavaScript no network counter. It averages over the
 * calls, and a seek, which moves the buffer at once, counts as 50 seconds of
 * film a second at most. */
export class BandwidthMeter {
  private last: { at: number; buffered: number } | null = null;
  private mbps = 0;

  read(buffered: number, bytesPerSec: number): number {
    const at = Date.now();
    const { last } = this;
    const elapsed = last ? (at - last.at) / 1000 : 0;
    if (last && elapsed < SHORTEST_SAMPLE_SEC) {
      return this.mbps;
    }
    this.last = { at, buffered };
    if (last) {
      const gained = Math.min(
        Math.max(0, buffered - last.buffered),
        elapsed * MOST_BUFFERED_PER_SEC,
      );
      this.average(((gained / elapsed) * bytesPerSec * BITS_PER_BYTE) / BITS_PER_MEGABIT);
    }
    return this.mbps;
  }

  private average(sample: number) {
    this.mbps =
      this.mbps === 0 ? sample : this.mbps * (1 - NEW_SAMPLE_WEIGHT) + sample * NEW_SAMPLE_WEIGHT;
  }
}
