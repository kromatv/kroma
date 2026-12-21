import { Reaction } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, IconButton, Text } from '@kromatv/ui/kit';
import { REACTION_GLYPH } from '#app/features/together/room/reaction-glyph';
import { useRoomReaction } from '#app/features/together/room/use-room-reaction.hook';

const DIAMETER = 36;

/** The six reactions in a row, each sent to the others with one press. */
export function RoomReactionRow({ session }: Readonly<{ session: RoomSession }>) {
  const t = useT();
  const react = useRoomReaction(session);
  return (
    <Box gap={6}>
      <Box row between align="center">
        {Reaction.options.map((reaction) => (
          <IconButton
            key={reaction}
            icon={REACTION_GLYPH[reaction]}
            diameter={DIAMETER}
            label={t(`together.reactionName.${reaction}`)}
            onPress={() => react.send(reaction)}
          />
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
