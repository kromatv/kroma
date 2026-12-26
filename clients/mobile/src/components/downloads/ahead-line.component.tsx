import { SettingLine } from '@kromatv/module-sdk';
import { formatGigabytes } from '@kromatv/ui/intl';
import { Select } from '@kromatv/ui/kit';
import { useDownloads } from '#mobile/lib/downloads';
import { AHEAD_ROOMS, type AheadRoom, toAheadRoom } from '#mobile/lib/downloads/ahead/room';
import { useI18n, useT } from '#mobile/lib/i18n';

/** The setting that lets the phone download what comes next by itself, as how
 *  much of the phone that may take. */
export function AheadLine() {
  const t = useT();
  const { locale } = useI18n();
  const { room, setRoom } = useDownloads().ahead;
  const label = t('offline.ahead');
  const nameOf = (size: AheadRoom) =>
    size === 0 ? t('offline.aheadOff') : formatGigabytes({ locale, t }, size);

  return (
    <SettingLine label={label} hint={t('offline.aheadHint')}>
      <Select.Root
        label={label}
        value={String(room)}
        onValueChange={(chosen) => setRoom(toAheadRoom(chosen))}
      >
        <Select.Trigger variant="plain" size="sm" />
        {AHEAD_ROOMS.map((size) => (
          <Select.Item key={size} value={String(size)} label={nameOf(size)} />
        ))}
      </Select.Root>
    </SettingLine>
  );
}
