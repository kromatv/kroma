import { Box } from '#ui/components/atoms/box';
import { Calendar, type CalendarRange } from '#ui/components/organisms/calendar';
import type { CalendarRootBase } from '#ui/components/organisms/calendar/calendar-props';
import { calendarWidth } from '#ui/components/organisms/calendar/calendar-width';
import { Popover } from '#ui/components/organisms/popover';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import type { AnchorAlign, AnchorSide } from '#ui/lib/popup/place-beside';
import { useDatePicker } from './date-picker-context';

type CalendarOptions = Pick<
  CalendarRootBase,
  | 'month'
  | 'defaultMonth'
  | 'onMonthChange'
  | 'min'
  | 'max'
  | 'unavailable'
  | 'numberOfMonths'
  | 'weekNumbers'
  | 'outsideDays'
  | 'fixedWeeks'
  | 'weekStart'
  | 'timeZone'
  | 'caption'
  | 'dayHint'
  | 'size'
>;

interface DatePickerPopupProps extends CalendarOptions {
  /** The edge of the trigger the panel hangs off, defaulting to `bottom`. */
  side?: AnchorSide;
  /** Which end of the trigger the panel lines up with, defaulting to `start`. */
  align?: AnchorAlign;
}

function spanOf([from, to]: readonly string[]): CalendarRange | null {
  return from === undefined || to === undefined ? null : { from, to };
}

function PickerCalendar(calendar: Readonly<CalendarOptions>) {
  const { value, range, disabled, pick, span } = useDatePicker('Popup');
  if (range) {
    return (
      <Calendar.Root
        {...calendar}
        range
        value={spanOf(value)}
        onValueCommit={(next) => span(next.from, next.to)}
        disabled={disabled}
        autoFocus
      />
    );
  }
  return (
    <Calendar.Root
      {...calendar}
      value={value[0] ?? null}
      onValueCommit={pick}
      disabled={disabled}
      autoFocus
    />
  );
}

/** The calendar, in a popup over the page while the picker is open: beside the
 *  trigger under a pointer, in a dialog under a D-pad. It takes the calendar's
 *  options; the value is the Root's. */
function Popup({ side = 'bottom', align = 'start', ...calendar }: Readonly<DatePickerPopupProps>) {
  const entry = useEntryDefaults();
  const size = calendar.size ?? entry.size;
  const width = calendarWidth({
    size,
    numberOfMonths: calendar.numberOfMonths ?? 1,
    weekNumbers: calendar.weekNumbers ?? false,
  });
  return (
    <Popover.Popup side={side} align={align} width={width}>
      <Box align="center">
        <PickerCalendar {...calendar} size={size} />
      </Box>
    </Popover.Popup>
  );
}

export type { DatePickerPopupProps };
export { Popup };
