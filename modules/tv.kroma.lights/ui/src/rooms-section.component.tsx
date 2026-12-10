import { useT } from '@kromatv/module-sdk';
import { Box } from '@kromatv/ui/kit';
import { type Bridge, type HueGroup, type Placed, type Rule, useGroups } from './api.gen';
import { Placeholder } from './placeholder.component';
import { RoomCard } from './room-card.component';
import { type Room, roomsOf } from './rooms';

/** What the lights of each room do while a title plays, once a bridge is paired. */
export function RoomsSection({
  bridge,
  devices,
  rules,
}: Readonly<{ bridge: Bridge | null; devices: readonly Placed[]; rules: readonly Rule[] }>) {
  const t = useT();
  if (!bridge) {
    return (
      <Placeholder
        icon="bulb-off"
        title={t('lights.roomsLocked')}
        hint={t('lights.roomsLockedHint')}
      />
    );
  }
  return <Rooms devices={devices} rules={rules} />;
}

function Rooms({
  devices,
  rules,
}: Readonly<{ devices: readonly Placed[]; rules: readonly Rule[] }>) {
  const t = useT();
  const lights = useGroups();
  const rooms = roomsOf(devices);

  if (!lights.reachable) {
    return (
      <Placeholder
        icon="plug-connected-x"
        title={t('lights.unreachableTitle')}
        hint={t('lights.bridgeUnreachable')}
      />
    );
  }
  if (rooms.length === 0) {
    return <Placeholder icon="sofa" title={t('lights.noRooms')} hint={t('lights.noRoomsHint')} />;
  }
  return <RoomList rooms={rooms} groups={lights.groups} rules={rules} />;
}

function RoomList({
  rooms,
  groups,
  rules,
}: Readonly<{ rooms: readonly Room[]; groups: readonly HueGroup[]; rules: readonly Rule[] }>) {
  return (
    <Box gap={16}>
      {rooms.map((room) => (
        <RoomCard
          key={room.name}
          room={room}
          groups={groups}
          rules={rules.filter((rule) => rule.room === room.name)}
        />
      ))}
    </Box>
  );
}
