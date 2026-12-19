import type { ReactNode } from 'react';
import type { AmbientMode } from '../../lib/ambient-light';

/** The glow behind the picture, off while the picture plays on another screen. */
export function glowWhileHere(
  ambient: AmbientMode | undefined,
  elsewhere: ReactNode,
): AmbientMode | undefined {
  return elsewhere == null ? ambient : 'off';
}

/** The subtitle the page draws: none while the picture plays on another screen. */
export function cueWhileHere(index: number | null, elsewhere: ReactNode): number | null {
  return elsewhere == null ? index : null;
}
