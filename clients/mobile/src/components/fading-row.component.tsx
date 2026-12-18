import { Box, styles, useDirection, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { STRIP_REACH } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import { GroundRamp } from './ground-ramp.component';

const FADE_W = 40;

type Edge = 'start' | 'end';

function EdgeFade({ edge, width }: Readonly<{ edge: Edge; width: number }>) {
  const s = useStyles(sDefinition);
  const solidOnRight = (edge === 'end') === (useDirection() === 'ltr');

  return (
    <GroundRamp
      from={solidOnRight ? 0 : 1}
      to={solidOnRight ? 1 : 0}
      direction="across"
      style={[s.edge, s[edge], { width }]}
    />
  );
}

/** A row that scrolls sideways, its two ends fading into the page ground so a
 *  child cut at the edge reads as more to scroll to. `start` and `end` are its
 *  inner margins; the end one grows to clear the fade, so the last child stands
 *  free of it once scrolled to. */
export function FadingRow({
  start,
  end,
  children,
}: Readonly<{ start: number; end: number; children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const margins = { paddingStart: start, paddingEnd: Math.max(end, FADE_W) };

  return (
    <Box>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.strip}
        contentContainerStyle={[s.row, margins]}
      >
        {children}
      </ScrollView>
      <EdgeFade edge="start" width={start} />
      <EdgeFade edge="end" width={FADE_W} />
    </Box>
  );
}

const sDefinition = styles({
  strip: { mt: -STRIP_REACH },
  row: { row: true, align: 'center', gap: 8, pt: STRIP_REACH, pb: spacing.md },
  edge: { absolute: true, top: 0, bottom: 0 },
  start: { start: 0 },
  end: { end: 0 },
});
