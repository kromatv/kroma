import { TIME_FORMAT_CHOICES, TIME_FORMAT_LABEL } from '@kromatv/core/react';
import { SettingLine } from '@kromatv/module-sdk';
import { Select } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { useTimeFormatPref } from '#mobile/lib/time-format-pref.hook';

/** The setting that says which clock times are written on, on every device of
 *  the account. */
export function TimeFormatLine() {
  const t = useT();
  const pref = useTimeFormatPref();
  const label = t('timeFormat.title');
  if (!pref) {
    return null;
  }
  return (
    <SettingLine label={label}>
      <Select.Root
        label={label}
        value={pref.value}
        onValueChange={(choice) => void pref.choose(choice)}
      >
        <Select.Trigger variant="plain" size="sm" />
        {TIME_FORMAT_CHOICES.map((choice) => (
          <Select.Item key={choice} value={choice} label={t(TIME_FORMAT_LABEL[choice])} />
        ))}
      </Select.Root>
    </SettingLine>
  );
}
