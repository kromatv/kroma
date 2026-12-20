import { useT } from '@kromatv/ui';
import { DeviceRow } from './cast-receiver-row.component';

/** The AirPlay screens a player can hand its picture to, through the system's
 *  own picker: whether one has it now, and the picker, which `show` must open
 *  inside the press that asked for it. */
export interface AirPlayChoice {
  active: boolean;
  show: () => void;
}

/** AirPlay as one row among the televisions: it opens the system's picker
 *  rather than naming a screen, since only that picker lists AirPlay ones. */
export function AirPlayRow({
  airPlay,
  onPicked,
}: Readonly<{ airPlay: AirPlayChoice; onPicked: () => void }>) {
  const t = useT();
  return (
    <DeviceRow
      icon="airplay"
      name={t('player.airplay')}
      detail={t(airPlay.active ? 'player.airplayTitle' : 'cast.airplayHint')}
      selected={airPlay.active}
      onPick={() => {
        airPlay.show();
        onPicked();
      }}
    />
  );
}
