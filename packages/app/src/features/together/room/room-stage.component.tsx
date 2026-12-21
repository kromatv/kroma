import type { ReactNode } from 'react';
import { RoomDock } from '#app/features/together/room/room-dock.component';
import { RoomPanel, type RoomPanelProps } from '#app/features/together/room/room-panel.component';
import { RoomPanelProvider } from '#app/features/together/room/room-panel-state';

/** A player in `children` with its room's panel: the room pill inside opens
 *  it, docked beside the picture in a wide window and under it in a tall one.
 *  Without a room, the player alone. */
export function RoomStage({
  children,
  ...room
}: Readonly<RoomPanelProps & { children: ReactNode }>) {
  return (
    <RoomPanelProvider session={room.session}>
      <RoomDock panel={<RoomPanel {...room} />}>{children}</RoomDock>
    </RoomPanelProvider>
  );
}
