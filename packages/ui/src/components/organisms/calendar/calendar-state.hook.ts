import { useMemo, useState } from 'react';
import type { ControlOf } from '#ui/lib/control';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { useDirection } from '#ui/lib/language/direction';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useLocaleDefault, useTDefault } from '#ui/services/i18n';
import type { CalendarDays, CalendarView } from './calendar-context';
import type { calendarControl } from './calendar-control';
import { useCalendarControl } from './calendar-control.hook';
import { type CalendarWeekday, monthAfter, monthOf, todayIn, weeksOf } from './calendar-dates';
import { useCalendarFocus } from './calendar-focus.hook';
import { type CalendarBounds, landing, leavesWeeks, moveOf, pageFor } from './calendar-keys';
import { lookOf, pickedOf, tabStopOf } from './calendar-looks';
import { type CalendarNames, calendarNames } from './calendar-names';
import { type CalendarPage, useCalendarPage } from './calendar-page.hook';
import type { CalendarRootProps } from './calendar-props';
import { commit } from './calendar-value';

type Control = ControlOf<typeof calendarControl>;

interface Keys {
  cursor: string | null;
  page: CalendarPage;
  bounds: CalendarBounds;
  fixedWeeks: boolean;
  setMonth: Control['setMonth'];
  moveTo: (date: string) => void;
}

function useKeyMoves({ cursor, page, bounds, fixedWeeks, setMonth, moveTo }: Keys) {
  const dir = useDirection();
  return (key: string, shift: boolean): boolean => {
    const move = moveOf(key, { dir, shift });
    if (move === null || cursor === null) {
      return false;
    }
    const weeks = weeksOf(monthOf(cursor), { weekStart: bounds.weekStart, fixedWeeks });
    if (leavesWeeks(cursor, move, weeks)) {
      return false;
    }
    const target = landing(cursor, move, bounds);
    if (target === null) {
      return true;
    }
    const first = page.fit(pageFor(target, page.first, page.months.length));
    if (first !== page.first) {
      setMonth(first, 'keys');
    }
    moveTo(target);
    return true;
  };
}

function availability(props: Readonly<CalendarRootProps>) {
  const { min, max, unavailable, disabled = false } = props;
  return (date: string) =>
    !disabled &&
    (min === undefined || date >= min) &&
    (max === undefined || date <= max) &&
    unavailable?.(date) !== true;
}

interface Pressing {
  control: Control;
  props: Readonly<CalendarRootProps>;
  setCursor: (date: string) => void;
}

function usePress({ control, props, setCursor }: Pressing) {
  const [anchor, setAnchor] = useState<string | null>(null);
  const press = useStableCallback((date: string) => {
    setCursor(date);
    if (props.range !== true) {
      control.pick(date);
      commit(props, date, date);
      return;
    }
    setAnchor(anchor === null ? date : null);
    if (anchor !== null) {
      control.span(anchor, date);
      commit(props, anchor, date);
    }
  });
  return { anchor, press };
}

type CalendarStateProps = Readonly<CalendarRootProps & { size: ControlSize }>;

interface DaysInput {
  props: CalendarStateProps;
  names: CalendarNames;
  press: (date: string) => void;
  focused: (date: string) => void;
  register: CalendarDays['register'];
}

function useDays({ props, names, press, focused, register }: DaysInput): CalendarDays {
  const t = useTDefault();
  const { size, disabled = false, dayHint } = props;
  const hintOf = useStableCallback((date: string) => dayHint?.(date));
  return useMemo(() => {
    const nameOf: CalendarDays['nameOf'] = ({ date, today }) => {
      const full = names.fullDate(date);
      const said = today ? t('calendar.today', { date: full }) : full;
      const hint = hintOf(date);
      return hint ? t('calendar.dayHint', { date: said, hint }) : said;
    };
    return { size, names, disabled, nameOf, hintOf, press, focused, register };
  }, [size, names, disabled, t, hintOf, press, focused, register]);
}

interface ViewInput {
  props: Readonly<CalendarRootProps>;
  control: Control;
  page: CalendarPage;
  today: string;
  cursor: string | null;
  anchor: string | null;
  weekStart: CalendarWeekday;
  key: CalendarView['key'];
}

function viewOf({ props, control, page, today, cursor, anchor, weekStart, key }: ViewInput) {
  const available = availability(props);
  const picked = pickedOf({ value: control.value, range: props.range === true, anchor, cursor });
  const view: CalendarView = {
    today,
    tabStop: tabStopOf([cursor, ...control.value, today], page.months, available),
    autoFocus: props.autoFocus ?? false,
    weekStart,
    fixedWeeks: props.fixedWeeks ?? false,
    outsideDays: props.outsideDays ?? true,
    weekNumbers: props.weekNumbers ?? false,
    caption: props.caption ?? 'label',
    page,
    lookOf: (date) => lookOf(date, picked, today),
    available,
    key,
    previous: control.previous,
    next: control.next,
    show: (month, at) => control.setMonth(page.fit(monthAfter(month, -at)), 'select'),
  };
  return view;
}

/** Everything a `<Calendar.Root>` publishes: what each day needs, which rarely
 *  changes, and what the grid draws, which follows the focus. */
function useCalendarState(props: CalendarStateProps) {
  const locale = useLocaleDefault();
  const names = useMemo(() => calendarNames(locale), [locale]);
  const today = useMemo(() => todayIn(props.timeZone), [props.timeZone]);
  const control = useCalendarControl(props, today);
  const page = useCalendarPage({ ...props, today }, control.month);
  const [cursor, setCursor] = useState<string | null>(null);
  const focus = useCalendarFocus();
  const { anchor, press } = usePress({ control, props, setCursor });
  const days = useDays({ props, names, press, focused: setCursor, register: focus.register });
  const weekStart = props.weekStart ?? names.weekStart;
  const key = useKeyMoves({
    cursor,
    page,
    bounds: { min: props.min, max: props.max, weekStart, available: availability(props) },
    fixedWeeks: props.fixedWeeks ?? false,
    setMonth: control.setMonth,
    moveTo: (date) => {
      setCursor(date);
      focus.focusLater(date);
    },
  });
  const view = viewOf({ props, control, page, today, cursor, anchor, weekStart, key });
  return { days, view };
}

export { useCalendarState };
