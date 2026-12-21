import { useT } from '@kromatv/ui';
import { IconButton } from '@kromatv/ui/kit';
import { type RoomPanelState, useRoomPanel } from '#app/features/together/room/room-panel-state';
import { useRoomsHeld } from '#app/features/together/use-rooms-held.hook';

const DIAMETER = 44;

/** A player's Watch together button while the person is in no room: it opens
 *  the panel on the people to watch what plays with (PLAY-87). Nothing in a
 *  room, where the player offers none, or on a server that holds no rooms. */
export function RoomStartButton() {
  const panel = useRoomPanel();
  return panel.offer ? <HeldStart panel={panel} /> : null;
}

function HeldStart({ panel }: Readonly<{ panel: RoomPanelState }>) {
  const t = useT();
  if (!useRoomsHeld()) {
    return null;
  }
  return (
    <IconButton
      icon="users-group"
      diameter={DIAMETER}
      active={panel.open}
      pressed={panel.open}
      label={t('together.watch')}
      onPress={panel.toggle}
    />
  );
}
