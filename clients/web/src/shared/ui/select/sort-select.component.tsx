import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { type IconName, Select, styles, useStyles } from '@kromatv/ui/kit';

import { CompactTrigger } from '#web/shared/ui/select/compact-trigger.component';

const sDefinition = styles({ trigger: { shrink: 0, minW: 196 } });

export interface SortSelectProps<Mode extends string> {
  modes: readonly Mode[];
  sort: Mode;
  onSort: (mode: Mode) => void;
  labels: Record<Mode, MessageKey>;
  icons: Record<Mode, IconName>;
}

/** The sort of a catalogue page: every mode with its icon, folded to the
 * current mode's icon on a phone. */
export function SortSelect<Mode extends string>({
  modes,
  sort,
  onSort,
  labels,
  icons,
}: Readonly<SortSelectProps<Mode>>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const labelOf = (mode: Mode) => {
    const key: MessageKey = labels[mode];
    return t(key);
  };
  const pick = (value: string) => {
    const mode = modes.find((one) => one === value);
    if (mode !== undefined) {
      onSort(mode);
    }
  };
  return (
    <Select.Root label={t('browse.sortBy')} value={sort} onValueChange={pick}>
      <CompactTrigger icon={icons[sort]} style={s.trigger} />
      {modes.map((mode) => (
        <Select.Item key={mode} value={mode} label={labelOf(mode)} icon={icons[mode]} />
      ))}
    </Select.Root>
  );
}
