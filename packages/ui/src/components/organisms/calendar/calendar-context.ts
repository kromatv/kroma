import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { FocusHandle } from '#ui/components/atoms/focusable';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';
import type { CalendarWeekday } from './calendar-dates';
import type { CalendarNames } from './calendar-names';
import type { CalendarPage } from './calendar-page.hook';

/** The face a day wears: what is picked, the middle of a span, today, or a day
 *  of the month either side. */
type DayLook = 'plain' | 'today' | 'selected' | 'middle' | 'outside';

/** What a caption draws between its arrows: the month's name, or a select for
 *  the month and one for the year. */
type CalendarCaption = 'label' | 'select';

interface CalendarDays {
  size: ControlSize;
  names: CalendarNames;
  disabled: boolean;
  nameOf: (day: { date: string; today: boolean }) => string;
  hintOf: (date: string) => string | undefined;
  press: (date: string) => void;
  focused: (date: string) => void;
  register: (
    date: string,
    handle: RefObject<FocusHandle | null>,
    view: RefObject<View | null>,
  ) => () => void;
}

interface CalendarView {
  today: string;
  tabStop: string | undefined;
  autoFocus: boolean;
  weekStart: CalendarWeekday;
  fixedWeeks: boolean;
  outsideDays: boolean;
  weekNumbers: boolean;
  caption: CalendarCaption;
  page: CalendarPage;
  lookOf: (date: string) => DayLook;
  available: (date: string) => boolean;
  key: (key: string, shift: boolean) => boolean;
  previous: () => void;
  next: () => void;
  show: (month: string, at: number) => void;
}

const [DaysContext, useCalendarDays] = partContext<CalendarDays>('Calendar.Root');
const [ViewContext, useCalendarView] = partContext<CalendarView>('Calendar.Root');

export type { CalendarCaption, CalendarDays, CalendarView, DayLook };
export { DaysContext, useCalendarDays, useCalendarView, ViewContext };
