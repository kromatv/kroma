import type { Reaction } from '@kromatv/client/together';
import type { IconName } from '@kromatv/ui/kit';

/** The glyph each reaction is drawn with, in the picker and over the picture. */
export const REACTION_GLYPH: Readonly<Record<Reaction, IconName>> = {
  heart: 'heart',
  laugh: 'mood-xd',
  wow: 'mood-surprised',
  sad: 'mood-sad',
  fire: 'flame',
  star: 'star',
};
