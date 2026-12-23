import type { DeviceState, RoomPresence } from '@kromatv/core';
import { useCallNow } from '@kromatv/core/react';
import { useState } from 'react';
import { RoomCamera } from '#app/features/together/room/room-camera.component';
import { RoomMic } from '#app/features/together/room/room-mic.component';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { RoomPill } from '#app/features/together/room/room-pill.component';
import { RoomReactions } from '#app/features/together/room/room-reactions.component';
import { RoomStartButton } from '#app/features/together/room/room-start-button.component';
import { useTightBar } from '#app/features/together/room/use-tight-bar.hook';

interface RoomBarProps {
  session: RoomPresence | null;
  kids: boolean;
  headphones?: boolean;
}

/** A room's buttons in a player's bar: the microphone, which suggests
 *  `headphones` the first time, the camera, the reactions and the pill that
 *  opens the room's panel, or outside a room the button that starts one. A bar
 *  too narrow for them all beside the title keeps the reactions and the pill,
 *  with the microphone once the person used it, and nothing while the panel is
 *  open, which holds the rest (PLAY-168). */
export function RoomBar({ session, kids, headphones = false }: Readonly<RoomBarProps>) {
  const tight = useTightBar();
  const { open } = useRoomPanel();
  const spoke = useSpoke(useCallNow().state.mic);
  if (tight && open) {
    return null;
  }
  return (
    <>
      <RoomStartButton />
      {tight && !spoke ? null : <RoomMic headphones={headphones && !tight} />}
      {tight ? null : <RoomCamera />}
      <RoomReactions session={session} />
      <RoomPill session={session} kids={kids} />
    </>
  );
}

function useSpoke(mic: DeviceState): boolean {
  const [spoke, setSpoke] = useState(false);
  if (mic === 'on' && !spoke) {
    setSpoke(true);
  }
  return spoke;
}
