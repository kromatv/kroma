import { useMemo } from 'react';
import type { CalendarRange } from '#ui/components/organisms/calendar';
import { listOf } from '#ui/components/organisms/calendar/calendar-value';
import { type ChangeDetails, type ControlOf, type ReasonOf, useControl } from '#ui/lib/control';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { datePickerControl } from './date-picker-control';

/** Why the picker opened, closed or took a date: `pick` and `span` for a press
 *  on the calendar, which also closes it, `toggle` for a press of the trigger,
 *  `outside`, `escape` and `back` for the ways out of the popup. */
type DatePickerReason = ReasonOf<typeof datePickerControl>;

/** What a change callback learns beside the value. */
type DatePickerDetails = ChangeDetails<DatePickerReason>;

interface DatePickerSingleValueProps {
  range?: false;
  /** `null` is no date picked, and the trigger shows the placeholder. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (next: string, details: DatePickerDetails) => void;
}

interface DatePickerRangeValueProps {
  /** Two presses on the calendar pick a span, and the second closes it. */
  range: true;
  value?: CalendarRange | null;
  defaultValue?: CalendarRange | null;
  onValueChange?: (next: CalendarRange, details: DatePickerDetails) => void;
}

type DatePickerValueProps = DatePickerSingleValueProps | DatePickerRangeValueProps;

type DatePickerControlProps = DatePickerValueProps & {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, details: DatePickerDetails) => void;
};

function report(
  props: Readonly<DatePickerValueProps>,
  next: readonly string[],
  details: DatePickerDetails,
): void {
  const [from, to = from] = next;
  if (from === undefined || to === undefined) {
    return;
  }
  if (props.range) {
    props.onValueChange?.({ from, to }, details);
  } else {
    props.onValueChange?.(from, details);
  }
}

function useDatePickerControl(
  props: Readonly<DatePickerControlProps>,
): ControlOf<typeof datePickerControl> {
  const value = useMemo(
    () => (props.value === undefined ? undefined : listOf(props.value)),
    [props.value],
  );
  const onValueChange = useStableCallback((next: readonly string[], details: DatePickerDetails) =>
    report(props, next, details),
  );
  const [control] = useControl(datePickerControl, {
    value,
    defaultValue: listOf(props.defaultValue ?? null),
    onValueChange,
    open: props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
  });
  return control;
}

export type {
  DatePickerDetails,
  DatePickerRangeValueProps,
  DatePickerReason,
  DatePickerSingleValueProps,
  DatePickerValueProps,
};
export { useDatePickerControl };
