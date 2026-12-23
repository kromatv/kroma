import type { DeviceState } from '@kromatv/core';
import { type HeardCall, useCallNow } from '@kromatv/core/react';
import { useRef } from 'react';
import { CallButton } from '#app/features/together/room/call-button.component';
import { micNotice, suggestsHeadphones } from '#app/features/together/room/call-notice';

const ICONS = { on: 'microphone', off: 'microphone-off' } as const;

interface RoomMicProps {
  headphones?: boolean;
  diameter?: number;
}

interface MicProps {
  call: HeardCall;
  mic: DeviceState;
  headphones: boolean;
  diameter?: number;
}

/** The microphone button of a player in a room's call (PLAY-142): it turns
 *  the person's microphone on, and off again at once (PLAY-144). From it opens
 *  why the device kept the microphone off and where to allow it (PLAY-158),
 *  and with `headphones`, the first time the microphone turns on, that
 *  headphones keep the film from reaching the others twice (PLAY-147). Nothing
 *  until the server takes calls in the room. */
export function RoomMic({ headphones = false, diameter }: Readonly<RoomMicProps>) {
  const { call, state } = useCallNow();
  if (!call || !state.open) {
    return null;
  }
  return <Mic call={call} mic={state.mic} headphones={headphones} diameter={diameter} />;
}

function Mic({ call, mic, headphones, diameter }: Readonly<MicProps>) {
  const suggested = useRef(false);
  const talk = async () => {
    await call.talk();
    const notice = micNotice(call.snapshot().mic, { suggests: headphones && !suggested.current });
    suggested.current ||= suggestsHeadphones(notice);
    return notice;
  };
  return (
    <CallButton
      label="together.mic.label"
      icons={ICONS}
      diameter={diameter}
      state={mic}
      turnOn={talk}
      turnOff={() => call.mute()}
    />
  );
}
