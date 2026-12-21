import type { UserId } from '@kromatv/client/accounts';
import type { RoomReaction, RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, backdropBlur, Icon, Text, styles, useStyles } from '@kromatv/ui/kit';
import { REACTION_GLYPH } from '#app/features/together/room/reaction-glyph';
import { useBriefly } from '#app/features/together/room/use-briefly.hook';
import { fromOthers, useRoomChat } from '#app/features/together/room/use-room-chat.hook';

const SHOWN_MS = 2000;
const GLYPH_SIZE = 28;
const BELOW_ACTIONS = 96;

const sDefinition = styles({
  corner: { position: 'absolute', end: 32, z: 30, pointerEvents: 'none' },
  frost: backdropBlur(12),
});

/** The reaction someone other than `viewer` sent last, over the picture with
 *  their name, `top` points down, for two seconds, whether the controls show
 *  or not. Nothing without a room. */
export function RoomReactionFloat({
  session,
  viewer,
  top = BELOW_ACTIONS,
}: Readonly<{ session: RoomSession | null; viewer: UserId | null; top?: number }>) {
  const { reaction } = useRoomChat(session);
  const shown = useBriefly(fromOthers(reaction, viewer), SHOWN_MS);
  return shown ? <Float shown={shown} top={top} /> : null;
}

function Float({ shown: { by, reaction }, top }: Readonly<{ shown: RoomReaction; top: number }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const said = t('together.reacted', {
    name: by.name,
    reaction: t(`together.reactionName.${reaction}`),
  });
  return (
    <Box style={[s.corner, { top }]} accessibilityLiveRegion="polite">
      <Box
        row
        align="center"
        gap={8}
        ps={8}
        pe={16}
        py={6}
        radius="pill"
        bg="black/60"
        style={s.frost}
        accessibilityLabel={said}
      >
        <Icon name={REACTION_GLYPH[reaction]} size={GLYPH_SIZE} color="white" />
        <Text variant="label" color="white">
          {by.name}
        </Text>
      </Box>
    </Box>
  );
}
