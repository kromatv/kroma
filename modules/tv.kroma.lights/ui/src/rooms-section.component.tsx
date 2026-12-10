import { useT } from '@kromatv/module-sdk';
import { Box, Callout } from '@kromatv/ui/kit';
import { type Bridge, type Placed, type Rule, useGroups } from './api.gen';
import { Placeholder } from './placeholder.component';
import { RoomCard } from './room-card.component';
import { roomsOf } from './rooms';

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
    return <Unreachable />;
  }
  if (rooms.length === 0) {
    return <Placeholder icon="sofa" title={t('lights.noRooms')} hint={t('lights.noRoomsHint')} />;
  }
  return (
    <Box gap={16}>
      {rooms.map((room) => (
        <RoomCard
          key={room.name}
          room={room}
          groups={lights.groups}
          rules={rules.filter((rule) => rule.room === room.name)}
        />
      ))}
    </Box>
  );
}

function Unreachable() {
  const t = useT();
  return (
    <Callout.Root tone="accent" icon="plug-connected-x">
      <Callout.Title>{t('lights.unreachableTitle')}</Callout.Title>
      <Callout.Detail>{t('lights.bridgeUnreachable')}</Callout.Detail>
    </Callout.Root>
  );
}
