import { Box } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { dockStyles, panelPlacement, SHUT_DOCK } from '#app/features/together/room/panel-placement';

/** The picture of a player in `children`, and while the room panel is open,
 *  `panel` beside it or under it, so nothing covers the picture. Null `panel`
 *  keeps the picture alone. The picture stays mounted as the panel comes and
 *  goes. */
export function RoomDock({ panel, children }: Readonly<{ panel: ReactNode; children: ReactNode }>) {
  const { open } = useRoomPanel();
  const placement = panelPlacement(useWindowDimensions());
  const styles = open && panel !== null ? dockStyles(placement) : SHUT_DOCK;
  return (
    <Box fill row={placement.beside}>
      <Box style={styles.picture}>{children}</Box>
      {styles.panel ? <Box style={styles.panel}>{panel}</Box> : null}
    </Box>
  );
}
