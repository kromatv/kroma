import { VideoAirPlayButton } from 'expo-video';
import { Platform, StyleSheet, View } from 'react-native';
import { DeviceRow } from '#mobile/components/cast/cast-device-row.component';
import { useT } from '#mobile/lib/i18n';

/** Whether this phone can hand its picture to an AirPlay screen. */
export const HAS_AIRPLAY = Platform.OS === 'ios';

/** AirPlay as one row of the player's device list. The whole row is the
 *  system's own picker, drawn clear over it, since only that picker lists
 *  AirPlay screens; `onDone` runs once the picker closes. */
export function AirPlayPickerRow({
  active,
  playing,
  onDone,
}: Readonly<{ active: boolean; playing: string; onDone(): void }>) {
  const t = useT();
  return (
    <View>
      <DeviceRow
        icon="airplay"
        name={t('player.airplay')}
        detail={active ? playing : t('cast.airplayHint')}
        selected={active}
      />
      <VideoAirPlayButton
        style={StyleSheet.absoluteFill}
        tint="transparent"
        activeTint="transparent"
        prioritizeVideoDevices
        onEndPresentingRoutes={onDone}
      />
    </View>
  );
}
