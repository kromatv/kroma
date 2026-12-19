import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';

const EVERY_MS = 10_000;

/** Where a title being cast stands, read when a beat is due. */
export interface ResumeReading {
  item: MediaItem;
  positionMs: number;
  playing: boolean;
}

/** Saves the resume point of a title playing on a Google Cast TV, which tells
 *  the server nothing itself: on every beat while it plays, and whenever the
 *  session asks (a pause, a stop, the end). */
export interface ResumeSaver {
  save: (item: MediaItem, positionMs: number) => void;
  start: (read: () => ResumeReading | null) => void;
  stop: () => void;
}

export function createResumeSaver(client: KromaClient): ResumeSaver {
  let beat: ReturnType<typeof setInterval> | null = null;
  const save = (item: MediaItem, positionMs: number) => {
    void client.playback
      .save(item.id, Math.max(0, positionMs), item.durationMs ?? null)
      .catch(() => undefined);
  };
  const stop = () => {
    if (beat !== null) {
      clearInterval(beat);
      beat = null;
    }
  };
  const start = (read: () => ResumeReading | null) => {
    stop();
    beat = setInterval(() => {
      const reading = read();
      if (reading?.playing) {
        save(reading.item, reading.positionMs);
      }
    }, EVERY_MS);
  };
  return { save, start, stop };
}
