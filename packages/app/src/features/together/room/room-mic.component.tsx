import type { MicState } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, Icon, IconButton, Popover, Text } from '@kromatv/ui/kit';
import { useRef, useState } from 'react';
import {
  type HeardCall,
  useCallNow,
} from '#app/features/together/room/room-call-context.component';
import {
  type MicNotice,
  micNotice,
  suggestsHeadphones,
} from '#app/features/together/room/mic-notice';
import { ControlsUp } from '#app/features/together/room/controls-up.component';
import { useBriefly } from '#app/features/together/room/use-briefly.hook';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const DIAMETER = 44;
const SHOWN_MS = 6000;

interface MicProps {
  call: HeardCall;
  mic: MicState;
  headphones: boolean;
}

/** The microphone button of a player in a room's call (PLAY-142): it turns
 *  the person's microphone on, and off again at once (PLAY-144). From it opens
 *  why the device kept the microphone off and where to allow it (PLAY-158),
 *  with a way into the device's settings where they hold the answer, and with
 *  `headphones`, the first time the microphone turns on, that headphones keep
 *  the film from reaching the others twice (PLAY-147). What the settings do not
 *  hold goes by itself after a few seconds. Nothing until the server takes
 *  calls in the room. */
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
  const waits = said?.settings === true;
  const brief = useBriefly(waits ? null : said, SHOWN_MS);
  return { press, shown: waits ? said : brief, dismiss: () => setSaid(null) };
}

function Mic(props: Readonly<MicProps>) {
  const t = useT();
  const { press, shown, dismiss } = useMicPress(props);
  const on = props.mic === 'on';
  return (
    <Popover.Root label={t('together.mic.label')} open={shown !== null} onOpenChange={dismiss}>
      <Popover.Trigger asChild>
        <IconButton
          icon={on ? 'microphone' : 'microphone-off'}
          diameter={DIAMETER}
          active={on}
          pressed={on}
          disabled={props.mic === 'opening'}
          label={t('together.mic.label')}
          onPress={press}
        />
      </Popover.Trigger>
      {shown ? (
        <Popover.Popup>
          <ControlsUp />
          <Notice notice={shown} onDone={dismiss} />
        </Popover.Popup>
      ) : null}
    </Popover.Root>
  );
}

function Notice({ notice, onDone }: Readonly<{ notice: MicNotice; onDone: () => void }>) {
  const t = useT();
  const { openSettings } = useAppPlatform();
  const open = () => {
    onDone();
    openSettings?.();
  };
  return (
    <>
      <Box row align="center" gap={12}>
        <Icon name={notice.icon} size={20} color="text" />
        <Text variant="meta" flex>
          {t(notice.said)}
        </Text>
      </Box>
      {notice.settings && openSettings ? (
        <Button label={t('account.uiLanguageOpenSettings')} onPress={open} />
      ) : null}
    </>
  );
}
