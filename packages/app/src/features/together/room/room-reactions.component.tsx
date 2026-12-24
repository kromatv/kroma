import { Reaction } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ReactionFace, ReactionPicker, Text } from '@kromatv/ui/kit';
import { useLiveRoom } from '@kromatv/core/react';
import { useState } from 'react';
import { ControlsUp } from '#app/features/together/room/controls-up.component';
import type { RoomButtonLook } from '#app/features/together/room/room-button-look';
import { useRoomReaction } from '#app/features/together/room/use-room-reaction.hook';

const DIAMETER = 44;

/** The reactions button of a player in a room: it opens the six faces beside
 *  it, over the picture, and a press sends one to the others, floats it over
 *  the picture and closes them. Nothing without a room, once it is over, and
 *  once the person left it. */
export function RoomReactions({
  session,
  look,
}: Readonly<{ session: RoomPresence | null; look?: RoomButtonLook }>) {
  const room = useLiveRoom(session);
  if (!session || !room) {
    return null;
  }
  return <Reactions session={session} look={look} />;
}

interface FacesProps {
  look?: RoomButtonLook;
  onReact: (reaction: string | null) => void;
}

function Faces({ look, onReact }: Readonly<FacesProps>) {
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
      <ReactionPicker.Trigger icon="mood-smile" diameter={DIAMETER} {...look} />
      {open ? <ControlsUp /> : null}
      {Reaction.options.map((kind) => (
        <ReactionPicker.Item key={kind} value={kind} label={t(`together.reactionName.${kind}`)}>
          <ReactionFace kind={kind} />
        </ReactionPicker.Item>
      ))}
    </ReactionPicker.Root>
  );
}

function Reactions({ session, look }: Readonly<{ session: RoomPresence; look?: RoomButtonLook }>) {
  const t = useT();
  const react = useRoomReaction(session);
  return (
    <>
      <Faces look={look} onReact={react.send} />
      {react.failed ? (
        <Text variant="meta" color="danger">
          {t('together.reactFailed')}
        </Text>
      ) : null}
    </>
  );
}
