import { z } from 'zod';
import { tryStorage } from '#web/shared/lib/device/try-storage';

const Height = z.coerce.number().positive();

const keyFor = (id: string, pitch: number) => `kroma.band:${id}:${pitch}`;

/** How tall the band `id` last stood across a grid whose rows are `pitch` apart,
 * or as tall as a row while it has not been drawn yet in this tab. */
export const bandHeight = (id: string, pitch: number): number =>
  tryStorage(() => Height.parse(sessionStorage.getItem(keyFor(id, pitch)))) ?? pitch;

/** Keeps the height a band was drawn at, so the page is as long when somebody
 * comes back to it as when they left. */
export function keepBandHeight(id: string, pitch: number, height: number): void {
  tryStorage(() => sessionStorage.setItem(keyFor(id, pitch), String(height)));
}
