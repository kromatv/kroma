import { type IconName, ListRow } from '@kromatv/ui/kit';
import { SettingRow } from '#mobile/components/setting-row.component';
import { useT } from '#mobile/lib/i18n';
import { useInRoom } from './room/player-room';
import type { SheetView } from './sheet-menu.component';
import { speedLabel } from './track-options';

interface Playing {
  audio: string;
  subtitle: string;
  rate: number;
}

interface Setting {
  view: SheetView;
  icon: IconName;
  label: string;
  value: string;
}

function useSettings({ audio, subtitle, rate }: Playing): Setting[] {
  const t = useT();
  const tracks: Setting[] = [
    { view: 'audio', icon: 'wave-sine', label: t('player.audioTrack'), value: audio },
    { view: 'subtitles', icon: 'badge-cc', label: t('player.subtitles'), value: subtitle },
  ];
  const speed: Setting = {
    view: 'speed',
    icon: 'gauge',
    label: t('player.speed'),
    value: speedLabel(t, rate),
  };
  return useInRoom() ? tracks : [...tracks, speed];
}

/** What plays, listed as the account's settings are: the sound, the subtitles
 * and, outside a room, the speed, each opening its choices. */
export function PlayerSettingsCard({
  onOpenSheet,
  ...playing
}: Readonly<Playing & { onOpenSheet: (view: SheetView) => void }>) {
  return (
    <ListRow.Group>
      {useSettings(playing).map(({ view, ...row }) => (
        <SettingRow key={view} {...row} ends="sheet" onPress={() => onOpenSheet(view)} />
      ))}
    </ListRow.Group>
  );
}
