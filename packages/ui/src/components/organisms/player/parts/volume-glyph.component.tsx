import {
  IconMute,
  IconVolHigh,
  IconVolLow,
} from '#ui/components/organisms/player/parts/icons.component';

/** The speaker at a level: silent, low or loud, wherever the player draws one. */
export function VolumeGlyph({ level, size }: Readonly<{ level: number; size: number }>) {
  if (level <= 0) {
    return <IconMute size={size} />;
  }
  return level < 0.5 ? <IconVolLow size={size} /> : <IconVolHigh size={size} />;
}
