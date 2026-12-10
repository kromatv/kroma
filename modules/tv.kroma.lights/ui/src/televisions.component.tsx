import { useT } from '@kromatv/module-sdk';
import { Box, Button, Combobox, Divider, IconWell, Row, Surface, Text } from '@kromatv/ui/kit';
import { Fragment, useState } from 'react';
import { type Placed, usePlace } from './api.gen';
import { Placeholder } from './placeholder.component';
import { roomChoices, roomsOf } from './rooms';

/** The account's televisions, each with the room it is in. */
export function Televisions({ devices }: Readonly<{ devices: readonly Placed[] }>) {
  const t = useT();
  if (devices.length === 0) {
    return (
      <Placeholder
        icon="device-tv"
        title={t('lights.noDevices')}
        hint={t('lights.noDevicesHint')}
      />
    );
  }
  const common = [t('lights.roomLiving'), t('lights.roomBedroom'), t('lights.roomOffice')];
  const rooms = roomChoices(roomsOf(devices), common);
  return (
    <Surface elevated pad="none">
      {devices.map((device, index) => (
        <Fragment key={device.id}>
          {index > 0 ? <Divider /> : null}
          <TelevisionRow device={device} rooms={rooms} />
        </Fragment>
      ))}
    </Surface>
  );
}

function TelevisionRow({ device, rooms }: Readonly<{ device: Placed; rooms: readonly string[] }>) {
  const t = useT();

  return (
    <Row gap={16} px={20} py={16} align="center" wrap>
      <IconWell name="device-tv" tone={device.room ? 'success' : 'neutral'} />
      <Box flex={1} gap={2} minW={160}>
        <Text variant="cardTitle">{device.name}</Text>
        <Text variant="meta" color="textDim">
          {device.room ? t('lights.inRoom', { room: device.room }) : t('lights.noRoomYet')}
        </Text>
      </Box>
      <RoomPicker device={device} rooms={rooms} />
    </Row>
  );
}

function RoomPicker({ device, rooms }: Readonly<{ device: Placed; rooms: readonly string[] }>) {
  const t = useT();
  const picked = usePicked(device);

  return (
    <Row gap={8} align="center" w={320} maxW="100%">
      <Box flex={1}>
        <Combobox.Root
          label={t('lights.room')}
          placeholder={t('lights.pickRoom')}
          value={picked.room}
          onValueChange={picked.setRoom}
          size="sm"
        >
          {rooms.map((name) => (
            <Combobox.Item key={name} value={name} />
          ))}
        </Combobox.Root>
      </Box>
      {picked.changed ? (
        <Button label={t('lights.save')} size="sm" onPress={picked.save} disabled={picked.busy} />
      ) : null}
    </Row>
  );
}

function usePicked(device: Placed) {
  const place = usePlace();
  const [room, setRoom] = useState(device.room ?? '');
  const save = () => {
    void place.run({ id: device.id, room: room.trim() });
  };
  return {
    room,
    setRoom,
    changed: room.trim() !== (device.room ?? ''),
    save,
    busy: place.busy,
  };
}
