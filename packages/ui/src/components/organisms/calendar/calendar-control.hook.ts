import { useMemo } from 'react';
import { type ChangeDetails, type ControlOf, type ReasonOf, useControl } from '#ui/lib/control';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { calendarControl } from './calendar-control';
import { monthOf } from './calendar-dates';
import { listOf } from './calendar-value';

/** Why the picked days or the month on show changed: `pick` and `span` for a
 *  press on a day, `previous` and `next` for the caption's arrows, `keys` for a
 *  key that turned the page, `select` for the caption's month and year. */
type CalendarReason = ReasonOf<typeof calendarControl>;

/** What a change callback learns beside the value. */
type CalendarDetails = ChangeDetails<CalendarReason>;

/** The two ends of a span of days, `from` never after `to`. */
interface CalendarRange {
  readonly from: string;
  readonly to: string;
}

interface CalendarSingleValueProps {
  multiple?: false;
  range?: false;
  /** `null` is nothing picked. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (next: string, details: CalendarDetails) => void;
  /** Every press on a day, the day already picked included. */
  onValueCommit?: (value: string) => void;
}

interface CalendarMultipleValueProps {
  /** Every press toggles a day; the value is the days held, in order. */
  multiple: true;
  range?: false;
  value?: readonly string[];
  defaultValue?: readonly string[];
  onValueChange?: (next: string[], details: CalendarDetails) => void;
}

interface CalendarRangeValueProps {
  multiple?: false;
  /** Two presses pick a span, and the value changes on the second. */
  range: true;
  value?: CalendarRange | null;
  defaultValue?: CalendarRange | null;
  onValueChange?: (next: CalendarRange, details: CalendarDetails) => void;
  /** The second press of every span, the span already picked included. */
  onValueCommit?: (value: CalendarRange) => void;
}

type CalendarValueProps =
  | CalendarSingleValueProps
  | CalendarMultipleValueProps
  | CalendarRangeValueProps;

type CalendarControlProps = CalendarValueProps & {
  month?: string;
  defaultMonth?: string;
  onMonthChange?: (next: string, details: CalendarDetails) => void;
};

function report(
  props: Readonly<CalendarValueProps>,
  next: readonly string[],
  details: CalendarDetails,
): void {
  const [first, ...rest] = next;
  if (first === undefined) {
    return;
  }
  if (props.range) {
    props.onValueChange?.({ from: first, to: rest.at(-1) ?? first }, details);
  } else if (props.multiple) {
    props.onValueChange?.([...next], details);
  } else {
    props.onValueChange?.(first, details);
  }
}

function useCalendarControl(
  props: Readonly<CalendarControlProps>,
  today: string,
): ControlOf<typeof calendarControl> {
  const value = useMemo(
    () => (props.value === undefined ? undefined : listOf(props.value)),
    [props.value],
  );
  const defaultValue = listOf(props.defaultValue ?? null);
  const onValueChange = useStableCallback((next: readonly string[], details: CalendarDetails) =>
    report(props, next, details),
  );
  const defaultMonth = props.defaultMonth ?? monthOf(value?.[0] ?? defaultValue[0] ?? today);
  const [control] = useControl(calendarControl, {
    multiple: props.multiple === true,
    value,
    defaultValue,
    onValueChange,
    month: props.month,
    defaultMonth,
    onMonthChange: props.onMonthChange,
  });
  return control;
}

export type {
  CalendarDetails,
  CalendarMultipleValueProps,
  CalendarRange,
  CalendarReason,
  CalendarRangeValueProps,
  CalendarSingleValueProps,
  CalendarValueProps,
};
export { useCalendarControl };
