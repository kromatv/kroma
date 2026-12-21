import type { ReactNode } from 'react';
import {
  type HeardCall,
  RoomCallContext,
} from '#app/features/together/room/room-call-context.component';
import { RoomDock } from '#app/features/together/room/room-dock.component';
import { RoomPanel, type RoomPanelProps } from '#app/features/together/room/room-panel.component';
import { RoomPanelProvider } from '#app/features/together/room/room-panel-state';

interface RoomStageProps extends RoomPanelProps {
  call?: HeardCall | null;
  children: ReactNode;
}

/** A player in `children` with its room's panel: the room pill inside opens
 *  it, docked beside the picture in a wide window and under it in a tall one.
 *  `call` is the room's call, for every part inside to show who talks and
 *  for the microphone button. Without a room, the player alone. */
export function RoomStage({ children, call = null, ...room }: Readonly<RoomStageProps>) {
  return (
    <RoomCallContext value={call}>
      <RoomPanelProvider session={room.session}>
        <RoomDock panel={<RoomPanel {...room} />}>{children}</RoomDock>
      </RoomPanelProvider>
    </RoomCallContext>
  );
}
