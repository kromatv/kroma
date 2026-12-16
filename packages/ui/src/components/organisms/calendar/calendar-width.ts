import { CONTROL, type ControlSize } from '#ui/lib/field/field-shell';

interface CalendarLayout {
  size: ControlSize;
  numberOfMonths: number;
  weekNumbers: boolean;
}

/** How wide a calendar's months are side by side: a square cell per day of the
 *  week, one more for the week numbers, and the shell's padding between two
 *  months. */
export function calendarWidth({ size, numberOfMonths, weekNumbers }: CalendarLayout): number {
  const metrics = CONTROL[size];
  const month = metrics.height * (weekNumbers ? 8 : 7);
  return numberOfMonths * month + (numberOfMonths - 1) * metrics.px;
}
