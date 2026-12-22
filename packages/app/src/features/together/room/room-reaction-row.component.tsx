import { Reaction } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, IconButton, ReactionFace, Text } from '@kromatv/ui/kit';
import { useRoomReaction } from '#app/features/together/room/use-room-reaction.hook';

const DIAMETER = 44;
const FACE = 30;
const GROWS = 1.3;

/** The six faces in a row, each sent to the others with one press and
 *  floated over the picture. */
export function RoomReactionRow({ session }: Readonly<{ session: RoomPresence }>) {
  const t = useT();
  const react = useRoomReaction(session);
  return (
    <Box gap={6}>
      <Box row between align="center">
        {Reaction.options.map((reaction) => (
          <IconButton
            key={reaction}
            variant="ghost"
            diameter={DIAMETER}
            focusScale={GROWS}
            label={t(`together.reactionName.${reaction}`)}
            onPress={() => react.send(reaction)}
          >
            <ReactionFace kind={reaction} size={FACE} />
          </IconButton>
        ))}
      </Box>
      {react.failed ? (
        <Text variant="meta" color="danger">
          {t('together.reactFailed')}
        </Text>
      ) : null}
    </Box>
  );
}
