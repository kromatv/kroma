import { Reaction } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ReactionPicker, Text } from '@kromatv/ui/kit';
import { REACTION_GLYPH } from '#app/features/together/room/reaction-glyph';
import { useRoomReaction } from '#app/features/together/room/use-room-reaction.hook';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

const DIAMETER = 44;

/** The reactions button of a player in a room: it opens the six reactions,
 *  and a press sends one to the others and closes them. Nothing without a
 *  room, once it is over, and once the person left it. */
export function RoomReactions({ session }: Readonly<{ session: RoomSession | null }>) {
  const room = useLiveRoom(session);
  if (!session || !room) {
    return null;
  }
  return <Reactions session={session} />;
}

function Reactions({ session }: Readonly<{ session: RoomSession }>) {
  const t = useT();
  const react = useRoomReaction(session);
  return (
    <>
      <ReactionPicker.Root label={t('together.react')} value={null} onValueChange={react.send}>
        <ReactionPicker.Trigger icon="mood-smile" diameter={DIAMETER} />
        {Reaction.options.map((reaction) => (
          <ReactionPicker.Item
            key={reaction}
            value={reaction}
            icon={REACTION_GLYPH[reaction]}
            label={t(`together.reactionName.${reaction}`)}
          />
        ))}
      </ReactionPicker.Root>
      {react.failed ? (
        <Text variant="meta" color="danger">
          {t('together.reactFailed')}
        </Text>
      ) : null}
    </>
  );
}
