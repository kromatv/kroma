import { Reaction } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ReactionFace, ReactionPicker, Text } from '@kromatv/ui/kit';
import { useRoomReaction } from '#app/features/together/room/use-room-reaction.hook';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

const DIAMETER = 44;

/** The reactions button of a player in a room: it opens the six faces, and a
 *  press sends one to the others, floats it over the picture and closes them. Nothing without a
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
            label={t(`together.reactionName.${reaction}`)}
          >
            <ReactionFace kind={reaction} />
          </ReactionPicker.Item>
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
