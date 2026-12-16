import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { CONTROL } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { useTDefault } from '#ui/services/i18n';
import { useCalendarDays, useCalendarView } from './calendar-context';
import { daysOfWeek, isoWeekOf, monthOf, type CalendarWeekday, weeksOf } from './calendar-dates';
import { CalendarDay, OutsideDay } from './calendar-day.component';

interface KeyEvent {
  nativeEvent: { key: string; shiftKey?: boolean };
  preventDefault: () => void;
  stopPropagation: () => void;
}

function Cell({ date, month }: Readonly<{ date: string; month: string }>) {
  const view = useCalendarView('Day');
  if (monthOf(date) !== month) {
    return <OutsideDay date={date} drawn={view.outsideDays} />;
  }
  return (
    <CalendarDay
      date={date}
      look={view.lookOf(date)}
      today={date === view.today}
      unavailable={!view.available(date)}
      tabbable={date === view.tabStop}
      autoFocus={view.autoFocus && date === view.tabStop}
    />
  );
}

function WeekNumber({ date }: Readonly<{ date: string }>) {
  const { size, names } = useCalendarDays('Week');
  const t = useTDefault();
  const week = isoWeekOf(date);
  const box = CONTROL[size].height;
  return (
    <Box role="rowheader" accessibilityLabel={t('calendar.week', { week })} w={box} h={box} center>
      <Text variant="meta" color="textDim">
        {names.count(week)}
      </Text>
    </Box>
  );
}

function Week({ week, month }: Readonly<{ week: readonly string[]; month: string }>) {
  const { weekNumbers } = useCalendarView('Week');
  return (
    <FocusRegion>
      <Box row role="row">
        {weekNumbers && week[0] ? <WeekNumber date={week[0]} /> : null}
        {week.map((date) => (
          <Cell key={date} date={date} month={month} />
        ))}
      </Box>
    </FocusRegion>
  );
}

function WeekdayHead({ day }: Readonly<{ day: CalendarWeekday }>) {
  const { size, names } = useCalendarDays('Grid');
  const box = CONTROL[size].height;
  return (
    <Box role="columnheader" accessibilityLabel={names.weekdayLong(day)} w={box} center>
      <Text variant="meta" color="textDim">
        {names.weekdayShort(day)}
      </Text>
    </Box>
  );
}

function WeekdayRow() {
  const { weekStart, weekNumbers } = useCalendarView('Grid');
  const { size } = useCalendarDays('Grid');
  const t = useTDefault();
  return (
    <Box row role="row" pb={CONTROL[size].gap / 2}>
      {weekNumbers ? (
        <Box
          role="columnheader"
          accessibilityLabel={t('calendar.weekColumn')}
          w={CONTROL[size].height}
        />
      ) : null}
      {daysOfWeek(weekStart).map((day) => (
        <WeekdayHead key={day} day={day} />
      ))}
    </Box>
  );
}

/** One month's days: a grid named after the month, its arrows the calendar's. */
function Grid({ month }: Readonly<{ month: string }>) {
  const { weekStart, fixedWeeks, key } = useCalendarView('Grid');
  const { names } = useCalendarDays('Grid');
  const onKeyDown = (event: KeyEvent) => {
    if (key(event.nativeEvent.key, event.nativeEvent.shiftKey === true)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  return (
    <Box role="grid" self="center" accessibilityLabel={names.caption(month)} onKeyDown={onKeyDown}>
      <WeekdayRow />
      <FocusColumn grid onKey={(direction) => key(direction, false)}>
        {weeksOf(month, { weekStart, fixedWeeks }).map((week) => (
          <Week key={week[0]} week={week} month={month} />
        ))}
      </FocusColumn>
    </Box>
  );
}

export { Grid };
