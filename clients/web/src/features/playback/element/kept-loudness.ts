import { z } from 'zod';
import { tryStorage } from '#web/shared/lib/device/try-storage';

const KEY = 'kroma:loudness';

const Loudness = z.object({ volume: z.number().min(0).max(1), muted: z.boolean() });

type Loudness = z.infer<typeof Loudness>;

/** The volume and the mute the viewer last left a film at, on this device. */
export const readLoudness = (): Loudness | null =>
  tryStorage(() => Loudness.parse(JSON.parse(String(localStorage.getItem(KEY)))));

/** Keeps the volume and the mute of a film for the next one. */
export function keepLoudness({ volume, muted }: Loudness): void {
  tryStorage(() => localStorage.setItem(KEY, JSON.stringify({ volume, muted })));
}
