// The device picker as the PLAYER shows it: the same list in the player's own
// shell, which is a plain <Modal>, because this screen is a native
// fullScreenModal and @gorhom's sheet renders behind it.

import { usePlayOn } from '@kromatv/app';
import type { DeviceId } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { ReactNode } from 'react';
import {
  AirPlayPickerRow,
  HAS_AIRPLAY,
} from '#mobile/components/cast/airplay-picker-row.component';
import { CastDeviceList } from '#mobile/components/cast/cast-device-list.component';
import { PlayerPanel } from '#mobile/player/player-panel.component';
import { usePlayerRoom } from '#mobile/player/room/player-room';

interface CastPanelProps {
  visible: boolean;
  onClose(): void;
  item: MediaItem;
  positionMs(): number;
  /** Whether an AirPlay screen has the picture now. */
  airPlay: boolean;
  onHanded(): void;
}

/** Every screen the player can hand `item` to, AirPlay among them: a
 *  television takes it from `positionMs`, in the player's room when people
 *  watch together, and `onHanded` runs once it has. */
export function CastPanel(props: Readonly<CastPanelProps>) {
  const { visible, onClose, item, positionMs, onHanded } = props;
  const playOn = usePlayOn(usePlayerRoom()?.session ?? null);
  const pick = async (id: DeviceId | null) => {
    onClose();
    if (id && !(await playOn(id, { itemId: item.id, positionMs: positionMs() }))) {
      onHanded();
    }
  };
  return (
    <PlayerPanel visible={visible} onClose={onClose}>
      {/* Never "this device": the player IS this device. */}
      <CastDeviceList onPick={(id) => void pick(id)} offerLocal={false} more={airPlayRow(props)} />
    </PlayerPanel>
  );
}

function airPlayRow({ item, airPlay, onClose }: Readonly<CastPanelProps>): ReactNode {
  if (!HAS_AIRPLAY) {
    return undefined;
  }
  return (
    <AirPlayPickerRow
      active={airPlay}
      playing={item.metadata?.title ?? item.title}
      onDone={onClose}
    />
  );
}
