import { styles, useStyles } from '#ui/core';
import { CONTROL, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { Caption } from './calendar-caption.component';
import { DaysContext, ViewContext } from './calendar-context';
import { Grid } from './calendar-grid.component';
import type { CalendarRootProps } from './calendar-props';
import { useCalendarState } from './calendar-state.hook';

function Month({ month, at }: Readonly<{ month: string; at: number }>) {
  return (
    <FocusColumn>
      <Caption month={month} at={at} />
      <Grid month={month} />
    </FocusColumn>
  );
}

/**
 * A month of days to pick from: one date, several under `multiple`, or a span
 * under `range`. Each month is a grid named after it, and the grid is one focus
 * region whose arrows move a day or a week, turning the page past the months on
 * show; Page Up and Page Down turn a month, Home and End go to the ends of the
 * week. A week's step off the first or last row leaves the grid, which is how a
 * remote reaches what is around it.
 *
 * ```tsx
 * <Calendar.Root value={date} onValueChange={setDate} />
 * <Calendar.Root range numberOfMonths={2} value={stay} onValueChange={setStay} />
 * ```
 */
function Root(props: Readonly<CalendarRootProps>) {
  const s = useStyles(sDefinition);
  const entry = useEntryDefaults();
  const { days, view } = useCalendarState({ ...props, size: props.size ?? entry.size });
  return (
    <DaysContext value={days}>
      <ViewContext value={view}>
        <RingScope placement="inside">
          <FocusRegion style={[s.months, { gap: CONTROL[days.size].px }, props.style]}>
            {view.page.months.map((month, at) => (
              <Month key={month} month={month} at={at} />
            ))}
          </FocusRegion>
        </RingScope>
      </ViewContext>
    </DaysContext>
  );
}

const sDefinition = styles({
  months: { wrap: true, align: 'flex-start' },
});

const Calendar = { Root };

export type { CalendarRange, CalendarDetails, CalendarReason } from './calendar-control.hook';
export type { CalendarWeekday } from './calendar-dates';
export type { CalendarRootProps };
export { Calendar };
