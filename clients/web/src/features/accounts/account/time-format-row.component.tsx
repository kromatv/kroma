import { TIME_FORMAT_CHOICES, TIME_FORMAT_LABEL } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { Select } from '@kromatv/ui/kit';
import { PrefRow, type useSave } from '#web/features/accounts/account/ui';
import { useTimeFormatPref } from '#web/features/accounts/account/use-time-format.hook';

/** The clock every time of day is written on, saved through `save` the moment
 *  it is picked. */
export function TimeFormatRow({ save }: Readonly<{ save: ReturnType<typeof useSave> }>) {
  const t = useT();
  const { value, choose } = useTimeFormatPref();
  const label = t('timeFormat.title');
  return (
    <PrefRow
      icon="clock"
      label={label}
      desc={t('timeFormat.desc')}
      control={
        <Select.Root
          label={label}
          value={value}
          onValueChange={(next) => void save.run(() => choose(next), t('account.saveFailed'))}
        >
          <Select.Trigger />
          {TIME_FORMAT_CHOICES.map((choice) => (
            <Select.Item key={choice} value={choice} label={t(TIME_FORMAT_LABEL[choice])} />
          ))}
        </Select.Root>
      }
    />
  );
}
