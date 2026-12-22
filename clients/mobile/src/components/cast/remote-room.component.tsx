import {
  RemoteRoomProvider,
  RoomPanel,
  RoomPanelProvider,
  RoomPill,
  RoomReactionFloat,
  RoomReactions,
  useRemoteRoom,
  useRoomPanel,
} from '@kromatv/app';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { useSession } from '#mobile/lib/session';
import { radius, spacing } from '#mobile/lib/theme';

function useProfile() {
  const { user } = useSession();
  return { viewer: user?.id ?? null, kids: user?.kids === true };
}

function useRemoteViewer() {
  return { session: useRemoteRoom(), ...useProfile() };
}

/** Keeps the signed-in profile in the room its television plays in, on every
 *  screen of `children`. */
export function SteeredRoom({ children }: Readonly<{ children: ReactNode }>) {
  const { viewer } = useProfile();
  return <RemoteRoomProvider viewer={viewer}>{children}</RemoteRoomProvider>;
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

/** The reactions button and the room's pill, for the top of a remote. Nothing
 *  while the television plays alone. */
export function RemoteRoomActions() {
  const { session, kids } = useRemoteViewer();
  return (
    <>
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
 *  and the rest in `children`. While the room's panel is open it takes the
 *  place of all but the controls, which stay in reach. */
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
      {picture}
      {controls}
      {children}
    </ScrollView>
  );
}

const sDefinition = styles({
  body: { gap: spacing.md, pb: spacing.xl },
  talking: { flex: 1, minH: 0, gap: spacing.md, pb: spacing.md },
  panel: { flex: 1, minH: 0, radius: radius.md, overflow: 'hidden' },
});
