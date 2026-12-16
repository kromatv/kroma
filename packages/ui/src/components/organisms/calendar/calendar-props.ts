import type { StyleProp, ViewStyle } from 'react-native';
import type { ControlSize } from '#ui/lib/field/field-shell';
import type { CalendarCaption } from './calendar-context';
import type { CalendarDetails, CalendarValueProps } from './calendar-control.hook';
import type { CalendarWeekday } from './calendar-dates';

interface CalendarRootBase {
  /** The first month on show, `YYYY-MM`; defaults to the first day picked's, else today's. */
  month?: string;
  defaultMonth?: string;
  onMonthChange?: (next: string, details: CalendarDetails) => void;
  /** The first day open to a pick, `YYYY-MM-DD`; the page stops at its month. */
  min?: string;
  /** The last day open to a pick; the page stops at its month. */
  max?: string;
  /** The days nobody may pick: struck through, read out as unavailable, skipped by the keys. */
  unavailable?: (date: string) => boolean;
  /** Months side by side, the first being `month`. Defaults to 1. */
  numberOfMonths?: number;
  /** Each week's ISO 8601 number at the head of its row. */
  weekNumbers?: boolean;
  /** Draws the neighbouring months' days, which are never stops. Defaults to true. */
  outsideDays?: boolean;
  /** Six weeks in every month, so the grid keeps its height as the page turns. */
  fixedWeeks?: boolean;
  /** The first column. Defaults to the reader's: Monday in French, Sunday in American English. */
  weekStart?: CalendarWeekday;
  /** The IANA zone whose date is today, and nothing else. Defaults to the device's. */
  timeZone?: string;
  /** `label` writes the month, `select` draws a month and a year select. Defaults to `label`. */
  caption?: CalendarCaption;
  /** A short line under a day's number, read out with its date: a price, a count. */
  dayHint?: (date: string) => string | undefined;
  /** The control shell's size; every day cell is a square of its height. */
  size?: ControlSize;
  disabled?: boolean;
  /** Focuses on mount the day Tab stops on: the first picked, else today, else the first open. */
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
}

type CalendarRootProps = CalendarRootBase & CalendarValueProps;

export type { CalendarRootBase, CalendarRootProps };
