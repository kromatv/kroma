import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { sharedStyle, styles, useStyleScope } from '#ui/core';
import { useFrameCorner } from './frame-corner.hook';
import { useTableGrid } from './table-columns';
import type { TableVariant } from './table-context';
import { framedWidth } from './table-room';

interface FrameProps {
  variant: TableVariant;
  label?: string;
  children: ReactNode;
}

function Frame({ variant, label, children }: Readonly<FrameProps>) {
  const scope = useStyleScope();
  const minWidth = useTableGrid()?.minWidth ?? 0;
  const corner = useFrameCorner(variant);
  const frame = variant === 'framed' ? s.framed : undefined;
  if (minWidth === 0) {
    return (
      <Box role="table" aria-label={label} style={frame}>
        {children}
      </Box>
    );
  }
  const width = variant === 'framed' ? framedWidth(minWidth, corner) : minWidth;
  const floor = sharedStyle(`table:floor:${width}`, { width, minWidth: width }, scope);
  return (
    <Box style={frame}>
      <ScrollView horizontal style={s.scroller} contentContainerStyle={s.track}>
        <Box role="table" aria-label={label} style={[s.wide, floor]}>
          {children}
        </Box>
      </ScrollView>
    </Box>
  );
}

const FRAME_RADIUS = 'xl';

const s = styles({
  framed: { border: 'border', radius: FRAME_RADIUS, bg: 'surface1', overflow: 'hidden' },
  scroller: { grow: 0, shrink: 1 },
  track: { grow: 1 },
  wide: { grow: 1 },
});

export { FRAME_RADIUS, Frame };
