import {
  type HoldControls,
  HoldControlsContext,
  RoomBanner,
  RoomCamera,
  RoomDock,
  RoomMic,
  RoomPanel,
  RoomPill,
  RoomReactionFloat,
  RoomReactions,
  RoomStartButton,
  RoomTiles,
  useRoomPanel,
} from '@kromatv/app';
import { useLiveSession } from '@kromatv/core/react';
import { PlayerClearance } from '@kromatv/ui';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { type ReactNode, useEffect } from 'react';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { usePlayerRoom, useRoomViewer } from '#mobile/player/room/player-room';

/** The room's controls in a player's bar, the microphone, the camera, the
 *  reactions and the pill that opens the room's panel, or outside a room the
 *  button that starts one. A bar that goes by itself is kept up by `hold` while
 *  one of them has something open. */
export function RoomActions({ hold = null }: Readonly<{ hold?: HoldControls | null }>) {
  const { session, kids } = useRoomViewer();
  return (
    <HoldControlsContext value={hold}>
      <RoomStartButton />
      <RoomMic />
      <RoomCamera />
      <RoomReactions session={session} />
      <RoomPill session={session} kids={kids} />
    </HoldControlsContext>
  );
}

function PlayerRoomPanel({ title }: Readonly<{ title: string }>) {
  const { session, viewer, kids } = useRoomViewer();
  return <RoomPanel session={session} viewer={viewer} kids={kids} title={title} />;
}

/** The picture of a phone player in `children`, with the room's panel about
 *  `title` docked beside it while open in `fullscreen`, where the details that
 *  take it in portrait are gone. */
export function RoomBeside({
  fullscreen,
  title,
  children,
}: Readonly<{ fullscreen: boolean; title: string; children: ReactNode }>) {
  return (
    <RoomDock panel={fullscreen ? <PlayerRoomPanel title={title} /> : null}>{children}</RoomDock>
  );
}

/** The details under the picture in `children`, or in their place the room's
 *  panel about `title` while it is open. */
export function RoomInstead({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return useRoomPanel().open ? <PlayerRoomPanel title={title} /> : children;
}

/** The room's banners and the others' reactions over the picture, `top`
 *  points down, out of sight and out of reach while the `controls` show so
 *  they never cover them. Nothing outside a room. */
export function RoomOverlay({ top, controls }: Readonly<{ top: number; controls: boolean }>) {
  const s = useStyles(sDefinition);
  const { session, viewer, kids } = useRoomViewer();
  if (!session) {
    return null;
  }
  return (
    <Box fill pointerEvents={controls ? 'none' : 'box-none'} style={controls ? s.unseen : null}>
      <RoomBanner session={session} viewer={viewer} kids={kids} top={top} />
      <RoomReactionFloat session={session} viewer={viewer} />
    </Box>
  );
}

/** The faces of everyone in the room whose camera is on, over the picture
 *  inside `insets`, out of the way of the controls, which reach `top` points
 *  down and `bottom` up. Nothing outside a room. */
export function RoomFaces({
  insets,
  top,
  bottom,
}: Readonly<{ insets: EdgeInsets; top: number; bottom: number }>) {
  const { session, viewer } = useRoomViewer();
  return (
    <Box fill dir="ltr" pointerEvents="box-none" style={{ start: insets.left, end: insets.right }}>
      <PlayerClearance top={top} bottom={bottom}>
        <RoomTiles session={session} viewer={viewer} />
      </PlayerClearance>
    </Box>
  );
}

/** Tells the room of the player around it whether the picture shows anywhere
 *  but this screen, picture in picture or AirPlay. Draws nothing. */
export function RoomSight({ elsewhere }: Readonly<{ elsewhere: boolean }>) {
  const see = usePlayerRoom()?.see;
  useEffect(() => {
    see?.(elsewhere);
  }, [see, elsewhere]);
  return null;
}

/** `children` but while the player around it plays in a room: what the room
 *  takes over, such as the speed everyone watches at, or the room's buttons
 *  need the space of. */
export function OutsideRoom({ children }: Readonly<{ children: ReactNode }>) {
  const live = useLiveSession(usePlayerRoom()?.session ?? null);
  return live ? null : children;
}

const sDefinition = styles({ unseen: { opacity: 0 } });
