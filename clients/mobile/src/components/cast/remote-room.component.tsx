import {
  OwnFace,
  RemoteRoomProvider,
  RoomCamera,
  RoomMic,
  RoomPanel,
  RoomPanelProvider,
  RoomPill,
  RoomReactionFloat,
  RoomReactions,
  useRemoteRoom,
  useRoomPanel,
} from '@kromatv/app';
import { useCallNow } from '@kromatv/core/react';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { useSession } from '#mobile/lib/session';
import { radius, spacing } from '#mobile/lib/theme';
import { useCameraInSight } from '#mobile/player/room/use-camera-in-sight.hook';

const FACE = 88;

function useProfile() {
  const { user } = useSession();
  return { viewer: user?.id ?? null, kids: user?.kids === true };
}

function useRemoteViewer() {
  return { session: useRemoteRoom(), ...useProfile() };
}

/** Keeps the person's camera beside a television off while they are out of the
 *  app, whichever of its screens is open (PLAY-164). Draws nothing. */
export function RemoteCameraInSight() {
  useCameraInSight(useCallNow().call);
  return null;
}

/** Keeps the signed-in profile in the room its television plays in, on every
 *  screen of `children`. */
export function SteeredRoom({ children }: Readonly<{ children: ReactNode }>) {
  const { viewer } = useProfile();
  return (
    <RemoteRoomProvider viewer={viewer}>
      <RemoteCameraInSight />
      {children}
    </RemoteRoomProvider>
  );
}

/** A remote in `children`, with the room its television plays in: the
 *  reactions rise over it, and the room's panel opens in it. */
export function RemoteRoom({ children }: Readonly<{ children: ReactNode }>) {
  const { session, viewer } = useRemoteViewer();
  return (
    <RoomPanelProvider session={session}>
      {children}
      {session ? <RoomReactionFloat session={session} viewer={viewer} /> : null}
    </RoomPanelProvider>
  );
}

/** The microphone, the camera, the reactions and the room's pill, for the top
 *  of a remote. Nothing while the television plays alone. */
export function RemoteRoomActions() {
  const { session, kids } = useRemoteViewer();
  return (
    <>
      <RoomMic />
      <RoomCamera />
      <RoomReactions session={session} />
      <RoomPill session={session} kids={kids} />
    </>
  );
}

interface RemoteBodyProps {
  title: string;
  picture: ReactNode;
  controls: ReactNode;
  children: ReactNode;
}

/** What a remote shows of a title: its `picture`, the `controls` of the player
 *  and the rest in `children`, with the person's own face over the picture
 *  while their camera is on. While the room's panel is open it takes the place
 *  of all but the controls, which stay in reach. */
export function RemoteBody({ title, picture, controls, children }: Readonly<RemoteBodyProps>) {
  const s = useStyles(sDefinition);
  const { session, viewer, kids } = useRemoteViewer();
  const { open } = useRoomPanel();
  if (session && open) {
    return (
      <Box style={s.talking}>
        {controls}
        <Box style={s.panel}>
          <RoomPanel session={session} viewer={viewer} kids={kids} title={title} />
        </Box>
      </Box>
    );
  }
  return (
    <ScrollView contentContainerStyle={s.body}>
      <Box style={s.picture}>
        {picture}
        <Box style={s.face} pointerEvents="none">
          <OwnFace session={session} viewer={viewer} size={FACE} />
        </Box>
      </Box>
      {controls}
      {children}
    </ScrollView>
  );
}

const sDefinition = styles({
  body: { gap: spacing.md, pb: spacing.xl },
  picture: { gap: spacing.md },
  face: { position: 'absolute', top: spacing.sm, end: spacing.sm },
  talking: { flex: 1, minH: 0, gap: spacing.md, pb: spacing.md },
  panel: { flex: 1, minH: 0, radius: radius.md, overflow: 'hidden' },
});
