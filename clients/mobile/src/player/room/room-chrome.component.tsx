import {
  RoomBanner,
  RoomMessages,
  RoomPeople,
  RoomReactionFloat,
  RoomReactions,
  useLiveSession,
} from '@kromatv/app';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { type ReactNode, useEffect } from 'react';
import { usePlayerRoom, useRoomViewer } from '#mobile/player/room/player-room';

/** The room's buttons in a player's bar: reactions, messages but to a Kids
 *  profile, and the people pill listing who watches `title`. Nothing outside a
 *  room. */
export function RoomActions({ title }: Readonly<{ title: string }>) {
  const { session, viewer, kids } = useRoomViewer();
  return (
    <>
      <RoomReactions session={session} />
      <RoomMessages session={session} viewer={viewer} kids={kids} />
      <RoomPeople session={session} title={title} />
    </>
  );
}

/** The room's banners and the others' reactions over the picture, `top`
 *  points down, out of sight while the `controls` show so they never cover
 *  them. Nothing outside a room. */
export function RoomOverlay({ top, controls }: Readonly<{ top: number; controls: boolean }>) {
  const s = useStyles(sDefinition);
  const { session, viewer, kids } = useRoomViewer();
  if (!session) {
    return null;
  }
  return (
    <Box fill pointerEvents="none" style={controls ? s.unseen : null}>
      <RoomBanner session={session} viewer={viewer} kids={kids} top={top} />
      <RoomReactionFloat session={session} viewer={viewer} top={top} />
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
