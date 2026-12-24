import { z } from 'zod';

const KEY = 'kroma:loudness';

const Loudness = z.object({ volume: z.number().min(0).max(1), muted: z.boolean() });

type Loudness = z.infer<typeof Loudness>;

/** The volume and the mute the viewer last left a film at, on this device. */
export function readLoudness(): Loudness | null {
  try {
    return Loudness.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null')).data ?? null;
  } catch {
    return null;
  }
}

/** Keeps the volume and the mute of a film for the next one. */
export function keepLoudness({ volume, muted }: Loudness): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ volume, muted }));
  } catch {
    return;
  }
}
