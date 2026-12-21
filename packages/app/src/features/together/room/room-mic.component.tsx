import type { MicState } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Icon, IconButton, Text } from '@kromatv/ui/kit';
import { useRef, useState } from 'react';
import {
  type HeardCall,
  useCallNow,
} from '#app/features/together/room/room-call-context.component';
import { RoomGlass } from '#app/features/together/room/room-glass.component';
import {
  type MicNotice,
  micNotice,
  suggestsHeadphones,
} from '#app/features/together/room/mic-notice';
import { useBriefly } from '#app/features/together/room/use-briefly.hook';

const DIAMETER = 44;
const SHOWN_MS = 6000;
const NOTICE_WIDTH = 300;

interface MicProps {
  call: HeardCall;
  mic: MicState;
  headphones: boolean;
}

/** The microphone button of a player in a room's call (PLAY-142): it turns
 *  the person's microphone on, and off again at once (PLAY-144). Beside it,
 *  for a few seconds, why the device kept the microphone off and where to
 *  allow it (PLAY-158), and with `headphones`, the first time the microphone
 *  turns on, that headphones keep the film from reaching the others twice
 *  (PLAY-147). Nothing until the server takes calls in the room. */
export function RoomMic({ headphones = false }: Readonly<{ headphones?: boolean }>) {
  const { call, state } = useCallNow();
  if (!call || !state.open) {
    return null;
  }
  return <Mic call={call} mic={state.mic} headphones={headphones} />;
}

function useMicPress({ call, mic, headphones }: MicProps) {
  const [said, setSaid] = useState<MicNotice | null>(null);
  const suggested = useRef(false);
  const talk = async () => {
    await call.talk();
    const notice = micNotice(call.snapshot().mic, { suggests: headphones && !suggested.current });
    suggested.current ||= suggestsHeadphones(notice);
    setSaid(notice);
  };
  const press = () => (mic === 'on' ? call.mute() : void talk());
  return { press, shown: useBriefly(said, SHOWN_MS) };
}

function Mic(props: Readonly<MicProps>) {
  const t = useT();
  const { press, shown } = useMicPress(props);
  const on = props.mic === 'on';
  return (
    <>
      {shown ? <Notice notice={shown} /> : null}
      <IconButton
        icon={on ? 'microphone' : 'microphone-off'}
        diameter={DIAMETER}
        active={on}
        pressed={on}
        disabled={props.mic === 'opening'}
        label={t('together.mic.label')}
        onPress={press}
      />
    </>
  );
}

function Notice({ notice }: Readonly<{ notice: MicNotice }>) {
  const t = useT();
  return (
    <RoomGlass row align="center" gap={10} maxW={NOTICE_WIDTH} ps={12} pe={14} py={8} radius="row">
      <Icon name={notice.icon} size={18} color="white" />
      <Text variant="meta" color="white" lines={3} flex>
        {t(notice.said)}
      </Text>
    </RoomGlass>
  );
}
