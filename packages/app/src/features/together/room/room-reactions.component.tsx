import { Reaction } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ReactionFace, ReactionPicker, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ControlsUp } from '#app/features/together/room/controls-up.component';
import { useRoomReaction } from '#app/features/together/room/use-room-reaction.hook';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

const DIAMETER = 44;

/** The reactions button of a player in a room: it opens the six faces beside
 *  it, over the picture, and a press sends one to the others, floats it over
 *  the picture and closes them. Nothing without a room, once it is over, and
 *  once the person left it. */
export function RoomReactions({ session }: Readonly<{ session: RoomSession | null }>) {
  const room = useLiveRoom(session);
  if (!session || !room) {
    return null;
  }
  return <Reactions session={session} />;
}

interface FacesProps {
  onReact: (reaction: string | null) => void;
}

function Faces({ onReact }: Readonly<FacesProps>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <ReactionPicker.Root
      label={t('together.react')}
      value={null}
      onValueChange={onReact}
      open={open}
      onOpenChange={setOpen}
      presentation="panel"
    >
      <ReactionPicker.Trigger icon="mood-smile" diameter={DIAMETER} />
      {open ? <ControlsUp /> : null}
      {Reaction.options.map((kind) => (
        <ReactionPicker.Item key={kind} value={kind} label={t(`together.reactionName.${kind}`)}>
          <ReactionFace kind={kind} />
        </ReactionPicker.Item>
      ))}
    </ReactionPicker.Root>
  );
}

function Reactions({ session }: Readonly<{ session: RoomSession }>) {
  const t = useT();
  const react = useRoomReaction(session);
  return (
    <>
      <Faces onReact={react.send} />
      {react.failed ? (
        <Text variant="meta" color="danger">
          {t('together.reactFailed')}
        </Text>
      ) : null}
    </>
  );
}
