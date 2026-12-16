import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { SegmentGroup, Select, useBreakpoint } from '@kromatv/ui/kit';
import { useStepAtLeast } from '#admin/shared/console/step-at-least.hook';

interface Choice {
  value: string;
  label: string;
}

interface ChoiceBarProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  labels: Readonly<Record<T, MessageKey>>;
  counts?: Readonly<Partial<Record<T, number>>>;
  onChange: (next: T) => void;
}

interface PickerProps {
  label: string;
  value: string;
  choices: readonly Choice[];
  onPick: (next: string) => void;
}

function NarrowPicker({ label, value, choices, onPick }: Readonly<PickerProps>) {
  return (
    <Select.Root label={label} value={value} onValueChange={onPick}>
      <Select.Trigger />
      {choices.map((choice) => (
        <Select.Item key={choice.value} value={choice.value} label={choice.label} />
      ))}
    </Select.Root>
  );
}

function SegmentPicker({ label, value, choices, onPick }: Readonly<PickerProps>) {
  return (
    <SegmentGroup.Root label={label} value={value} onValueChange={onPick}>
      {choices.map((choice) => (
        <SegmentGroup.Item key={choice.value} value={choice.value}>
          <SegmentGroup.Label>{choice.label}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

type Options<T extends string> = Pick<
  ChoiceBarProps<T>,
  'options' | 'labels' | 'counts' | 'onChange'
>;

function counted(label: string, count: number | undefined): string {
  return count === undefined ? label : `${label} · ${count}`;
}

function useChoices<T extends string>({ options, labels, counts, onChange }: Options<T>) {
  const t = useT();
  const choices = options.map((one) => {
    const key: MessageKey = labels[one];
    return { value: one, label: counted(t(key), counts?.[one]) };
  });
  const onPick = (next: string) => {
    const hit = options.find((one) => one === next);
    if (hit) {
      onChange(hit);
    }
  };
  return { choices, onPick };
}

/** One choice among a few: a segmented row from the `segmentsFrom` breakpoint
 *  (`md` unless told), where there is room for it, and a select below it,
 *  where the row would run off its line. A choice with a number in `counts`
 *  says it after its label. */
export function ChoiceBar<T extends string>({
  label,
  value,
  segmentsFrom = 'md',
  ...options
}: Readonly<ChoiceBarProps<T> & { segmentsFrom?: 'md' | 'lg' }>) {
  const picked = useChoices(options);
  const Picker = useStepAtLeast(segmentsFrom) ? SegmentPicker : NarrowPicker;
  return <Picker label={label} value={value} {...picked} />;
}

/** One choice between two short labels, a segmented row at every width since
 *  it fits a phone too. */
export function SegmentBar<T extends string>({
  label,
  value,
  ...options
}: Readonly<ChoiceBarProps<T>>) {
  return <SegmentPicker label={label} value={value} {...useChoices(options)} />;
}

const MOST_TABS_ON_PHONE = 4;

/** The tabs of a console page, on one line at every width: a segmented row,
 *  which scrolls sideways when its labels run past the edge, and a select on a
 *  phone once there are more than four, too many to read in a row there. */
export function TabBar<T extends string>({
  label,
  value,
  ...options
}: Readonly<ChoiceBarProps<T>>) {
  const picked = useChoices(options);
  const phone = useBreakpoint() === 'base';
  const crowded = phone && options.options.length > MOST_TABS_ON_PHONE;
  const Picker = crowded ? NarrowPicker : SegmentPicker;
  return <Picker label={label} value={value} {...picked} />;
}
