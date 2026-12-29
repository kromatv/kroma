import { Box, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { Room } from '#app/shared/layout/section-room';
import { SectionRoom } from '../home/shapes/section-room.component';
import { ShapeHeading } from '../home/shapes/shape-heading.component';

const s = styles({
  section: { mt: 40, '@lg': { mt: 56 } },
  head: { row: true, align: 'baseline', justify: 'space-between', gap: 16, mb: 14 },
  heading: { shrink: 1 },
});

interface TitleSectionProps {
  title: string;
  /** A count or a remark across from the heading. */
  aside?: string;
  children: (room: Room) => ReactNode;
}

/** A part of a title's page: its heading, then what `children` draws in the room there is. */
export function TitleSection({ title, aside, children }: Readonly<TitleSectionProps>) {
  return (
    <SectionRoom>
      {(room) => (
        <Box style={s.section}>
          <Box style={[s.head, room.gutters]}>
            <Box style={s.heading}>
              <ShapeHeading>{title}</ShapeHeading>
            </Box>
            {aside ? (
              <Text variant="label" color="textMuted">
                {aside}
              </Text>
            ) : null}
          </Box>
          {children(room)}
        </Box>
      )}
    </SectionRoom>
  );
}
