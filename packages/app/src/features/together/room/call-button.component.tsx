import type { DeviceState } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useBriefly } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { Box, Button, Icon, IconButton, type IconName, Popover, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { CallNotice } from '#app/features/together/room/call-notice';
import type { RoomButtonLook } from '#app/features/together/room/room-button-look';
import { ControlsUp } from '#app/features/together/room/controls-up.component';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const DIAMETER = 44;
const SHOWN_MS = 6000;

interface CallButtonProps {
  label: MessageKey;
  icons: { on: IconName; off: IconName };
  look?: RoomButtonLook;
  state: DeviceState;
  /** Turns the device on, and gives what to say once it answered. */
  turnOn: () => Promise<CallNotice | null>;
  turnOff: () => void;
}

function useNotice(): [CallNotice | null, (notice: CallNotice | null) => void] {
  const [said, setSaid] = useState<CallNotice | null>(null);
  const waits = said?.settings === true;
  const brief = useBriefly(waits ? null : said, SHOWN_MS);
  return [waits ? said : brief, setSaid];
}

function useSwitch({ state, turnOn, turnOff }: Readonly<CallButtonProps>) {
  const [shown, say] = useNotice();
  const on = state === 'on';
  const press = () => (on ? turnOff() : void turnOn().then(say));
  return { shown, on, press, dismiss: () => say(null) };
}

/** The button of a player that turns the person's microphone or camera on in a
 *  room's call, and off again at once. From it opens what the device answered,
 *  such as why it stayed off, with a way into the device's settings where they
 *  hold the answer. What the settings do not hold goes by itself after a few
 *  seconds. */
export function CallButton(props: Readonly<CallButtonProps>) {
  const { label, icons, state, look } = props;
  const t = useT();
  const { shown, on, press, dismiss } = useSwitch(props);
  return (
    <Popover.Root label={t(label)} open={shown !== null} onOpenChange={dismiss}>
      <Popover.Trigger asChild>
        <IconButton
          icon={on ? icons.on : icons.off}
          diameter={DIAMETER}
          {...look}
          active={on}
          pressed={on}
          disabled={state === 'opening'}
          label={t(label)}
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

function Notice({ notice, onDone }: Readonly<{ notice: CallNotice; onDone: () => void }>) {
  const t = useT();
  const { openSettings } = useAppPlatform();
  const open =
    notice.settings && openSettings
      ? () => {
          onDone();
          openSettings();
        }
      : null;
  return (
    <>
      <Box row align="center" gap={12}>
        <Icon name={notice.icon} size={20} color="text" />
        <Text variant="meta" flex>
          {t(notice.said)}
        </Text>
      </Box>
      {open ? <Button label={t('account.uiLanguageOpenSettings')} onPress={open} /> : null}
    </>
  );
}
