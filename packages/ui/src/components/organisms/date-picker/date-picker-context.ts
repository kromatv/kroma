import type { ControlOf } from '#ui/lib/control';
import { partContext } from '#ui/lib/parts/part-context';
import type { datePickerControl } from './date-picker-control';

type DatePickerState = Pick<ControlOf<typeof datePickerControl>, 'value' | 'pick' | 'span'> & {
  range: boolean;
  disabled: boolean;
  label: string | undefined;
  written: string | undefined;
  placeholder: string;
};

const [DatePickerContext, useDatePicker] = partContext<DatePickerState>('DatePicker.Root');

export type { DatePickerState };
export { DatePickerContext, useDatePicker };
