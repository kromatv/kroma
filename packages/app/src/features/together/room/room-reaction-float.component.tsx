import type { UserId } from '@kromatv/client/accounts';
import type { RoomPresence } from '@kromatv/core';
import { useRoomReactions } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { Box, REACTION_FLOAT_MS, ReactionFloat, styles, useStyles } from '@kromatv/ui/kit';

const sDefinition = styles({
  corner: { position: 'absolute', end: 32, bottom: 176, z: 30, pointerEvents: 'none' },
});

/** The reactions sent in a room, the viewer's own as soon as they pick one,
 *  floating up from the bottom end of the picture whether the controls show or
 *  not. The viewer's own float with no name. Nothing without a room. */
export function RoomReactionFloat({
  session,
  viewer,
}: Readonly<{ session: RoomPresence | null; viewer: UserId | null }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const reactions = useRoomReactions(session, { viewer, shownMs: REACTION_FLOAT_MS, t });
  return session ? (
    <Box style={s.corner}>
      <ReactionFloat reactions={reactions} />
    </Box>
  ) : null;
}
