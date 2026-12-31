import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { DEVICE_GROUPS } from '#tv/shared/settings/groups';
import { GATE_MARK, KromaMark } from '#tv/shared/ui';
import { useAppPanes } from './settings/app-panes.hook';
import type { SettingsPane } from './settings/panes';
import { SettingsPanes } from './settings/settings-panes.component';

const GROUP_PANES: readonly SettingsPane[] = DEVICE_GROUPS.map((group) => ({
  kind: 'group',
  group,
}));

/** Device settings (route `deviceSettings`), reachable from the signed-out
 * profile picker: the prefs that must not require an account. */
export function TvDeviceSettings() {
  const t = useT();
  const appPanes = useAppPanes();

  return (
    <SettingsPanes
      header={
        <Box row align="center" gap={20}>
          <KromaMark size={GATE_MARK} />
          <Text variant="headingTv">{t('deviceSettings.title')}</Text>
        </Box>
      }
      sections={[GROUP_PANES, appPanes]}
    />
  );
}
