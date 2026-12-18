import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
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

/** What covers the picture while it plays on another screen, or nothing. */
export function StageElsewhere({ children }: Readonly<{ children?: ReactNode }>) {
  const s = useStyles(definition);
  if (children == null) {
    return null;
  }
  return <Box style={s.cover}>{children}</Box>;
}

const definition = styles({
  cover: { fill: true, pointerEvents: 'none' },
});
