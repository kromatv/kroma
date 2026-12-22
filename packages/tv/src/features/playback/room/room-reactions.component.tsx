import { useRoomReactions } from '@kromatv/core/react';
import { usePlayerClearance, useT } from '@kromatv/ui';
import {
  ease,
  GlideView,
  REACTION_FLOAT_MS,
  ReactionFloat,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { useAuth } from '#tv/shared/providers/auth';

const SIZE = 96;
const EDGE = 64;
const SETTLE_MS = 320;

const sDefinition = styles({
  corner: { position: 'absolute', end: EDGE, bottom: 0, z: 25, pointerEvents: 'none' },
});

/** The reactions people in the player's room send, floating up from the bottom
 *  corner of the picture, over the player's bar while it shows (PLAY-134).
 *  Nothing outside a room. */
export function RoomReactions() {
  const t = useT();
  const s = useStyles(sDefinition);
  const viewer = useAuth().user?.id ?? null;
  const { bottom } = usePlayerClearance();
  const session = usePlayerRoom()?.session ?? null;
  const reactions = useRoomReactions(session, { viewer, shownMs: REACTION_FLOAT_MS, t });
  return session ? (
    <GlideView y={-Math.max(EDGE, bottom)} ms={SETTLE_MS} easing={ease.glide} style={s.corner}>
      <ReactionFloat reactions={reactions} size={SIZE} />
    </GlideView>
  ) : null;
}
