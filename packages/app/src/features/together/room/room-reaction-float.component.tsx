import type { UserId } from '@kromatv/client/accounts';
import type { RoomPresence } from '@kromatv/core';
import { useRoomReactions } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { Box, REACTION_FLOAT_MS, ReactionFloat, styles, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

const sDefinition = styles({
  corner: {
    position: 'absolute',
    top: 12,
    bottom: 0,
    end: 32,
    z: 30,
    justify: 'flex-end',
    pointerEvents: 'none',
  },
  lift: { h: 176, minH: 0, shrink: 1 },
});

/** The reactions sent in a room, the viewer's own as soon as they pick one,
 *  floating up from the bottom end of the picture whether the controls show or
 *  not, and never past its top: over a short picture, as above a phone's panel,
 *  they start lower and smaller. The viewer's own float with no name. Nothing
 *  without a room. */
export function RoomReactionFloat({
  session,
  viewer,
}: Readonly<{ session: RoomPresence | null; viewer: UserId | null }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const [height, setHeight] = useState<number>();
  const measure = ({ nativeEvent }: LayoutChangeEvent) => setHeight(nativeEvent.layout.height);
  const reactions = useRoomReactions(session, { viewer, shownMs: REACTION_FLOAT_MS, t });
  return session ? (
    <Box style={s.corner} onLayout={measure}>
      <ReactionFloat reactions={reactions} maxHeight={height} />
      <Box style={s.lift} />
    </Box>
  ) : null;
}
