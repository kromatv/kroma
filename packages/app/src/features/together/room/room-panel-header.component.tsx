import type { Room } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { Box, Focusable, Icon, IconButton, styles, Text, useStyles } from '@kromatv/ui/kit';
import { RoomFaceStack } from '#app/features/together/room/room-face.component';
import { RoomCamera } from '#app/features/together/room/room-camera.component';
import { RoomMic } from '#app/features/together/room/room-mic.component';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';
import { useTightBar } from '#app/features/together/room/use-tight-bar.hook';

const FACE = 30;
const BUTTON = 40;

const sDefinition = styles({
  bar: { border: 'border', borderWidth: 0, borderBottomWidth: 1 },
  title: { flex: 1, minW: 0 },
});

interface RoomPanelHeaderProps {
  room: Room;
  onPeople: () => void;
  onInvite: () => void;
}

/** The head of a room's panel: the ringed faces of who is here, which open
 *  the list of people and its Leave, then the microphone and the camera where
 *  the player's bar has no room for them, Invite and Close. */
export function RoomPanelHeader({ room, onPeople, onInvite }: Readonly<RoomPanelHeaderProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <Box row align="center" gap={8} px={16} pt={16} pb={12} style={s.bar}>
      <Faces room={room} onPress={onPeople} />
      <Devices />
      <IconButton
        icon="user-plus"
        diameter={BUTTON}
        label={t('together.invite')}
        onPress={onInvite}
      />
      <CloseButton />
    </Box>
  );
}

function Devices() {
  return useTightBar() ? (
    <>
      <RoomMic look={{ diameter: BUTTON }} />
      <RoomCamera look={{ diameter: BUTTON }} />
    </>
  ) : null;
}

function Faces({ room, onPress }: Readonly<{ room: Room; onPress: () => void }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <Box align="flex-start" style={s.title}>
      <Focusable label={t('together.watching', { count: room.members.length })} onPress={onPress}>
        <Box row align="center" gap={4}>
          <RoomFaceStack members={room.members} size={FACE} />
          <Icon name="chevron-right" size={16} color="glyph" />
        </Box>
      </Focusable>
    </Box>
  );
}

interface RoomPanelSubHeaderProps {
  title: string;
  hint?: string;
  onBack?: () => void;
}

/** The head of a view inside a room's panel: Back, without `onBack` none, its
 *  title, and Close. */
export function RoomPanelSubHeader({ title, hint, onBack }: Readonly<RoomPanelSubHeaderProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <Box row align="center" gap={8} px={16} pt={16} pb={12} style={s.bar}>
      {onBack ? (
        <IconButton
          icon="chevron-left"
          variant="ghost"
          diameter={BUTTON}
          label={t('common.back')}
          onPress={onBack}
        />
      ) : null}
      <Box style={s.title}>
        <Text variant="cardTitle" color="text" lines={1}>
          {title}
        </Text>
        {hint ? (
          <Text variant="meta" color="textMuted" lines={1}>
            {hint}
          </Text>
        ) : null}
      </Box>
      <CloseButton />
    </Box>
  );
}

function CloseButton() {
  const t = useT();
  const { hide } = useRoomPanel();
  return <IconButton icon="x" diameter={BUTTON} label={t('common.close')} onPress={hide} />;
}
