import { Reaction } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ReactionPicker, Text } from '@kromatv/ui/kit';
import { useMutation } from '@tanstack/react-query';
import { REACTION_GLYPH } from '#app/features/together/room/reaction-glyph';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

const DIAMETER = 32;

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
  const sent = useMutation({
    mutationFn: (next: string | null) => session.react(Reaction.parse(next)),
  });
  return (
    <>
      <ReactionPicker.Root
        label={t('together.react')}
        value={null}
        onValueChange={(next) => sent.mutate(next)}
      >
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
      {sent.isError ? (
        <Text variant="meta" color="danger">
          {t('together.reactFailed')}
        </Text>
      ) : null}
    </>
  );
}
