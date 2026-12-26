import { NONE } from '#ui/lib/parts/one-or-many';
import type { CalendarRange, CalendarValueProps } from './calendar-control.hook';
import { ordered } from './calendar-dates';

type AnyValue = string | readonly string[] | CalendarRange | null;

/** A value of any of the three modes as the days it holds, in order. */
function listOf(value: AnyValue): readonly string[] {
  if (value === null) {
    return NONE;
  }
  if (typeof value === 'string') {
    return [value];
  }
  return 'from' in value ? [value.from, value.to] : value;
}

/** Tells the app a press finished a pick, whether or not it changed the value. */
function commit(props: Readonly<CalendarValueProps>, first: string, last: string): void {
  if (props.range) {
    const [from, to] = ordered(first, last);
    props.onValueCommit?.({ from, to });
  } else if (!props.multiple) {
    props.onValueCommit?.(last);
  }
}

export { commit, listOf };
