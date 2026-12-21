import type { Room } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { Box, Focusable, Icon, IconButton, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { RoomFaceStack } from '#app/features/together/room/room-face.component';
import { useRoomPanel } from '#app/features/together/room/room-panel-state';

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
 *  the list of people and its Leave, then Invite and Close. */
export function RoomPanelHeader({ room, onPeople, onInvite }: Readonly<RoomPanelHeaderProps>) {
  const t = useT();
  return (
    <Bar>
      <Faces room={room} onPress={onPeople} />
      <IconButton
        icon="user-plus"
        diameter={BUTTON}
        label={t('together.invite')}
        onPress={onInvite}
      />
      <CloseButton />
    </Bar>
  );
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
  onBack: () => void;
}

/** The head of a view inside a room's panel: Back, its title, and Close. */
export function RoomPanelSubHeader({ title, hint, onBack }: Readonly<RoomPanelSubHeaderProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <Bar>
      <IconButton
        icon="chevron-left"
        variant="ghost"
        diameter={BUTTON}
        label={t('common.back')}
        onPress={onBack}
      />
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
    </Bar>
  );
}

function Bar({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Box row align="center" gap={8} px={16} pt={16} pb={12} style={s.bar}>
      {children}
    </Box>
  );
}

function CloseButton() {
  const t = useT();
  const { hide } = useRoomPanel();
  return <IconButton icon="x" diameter={BUTTON} label={t('common.close')} onPress={hide} />;
}
