import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Field } from '#ui/components/molecules/field';
import { InputGroup } from '#ui/components/molecules/input-group';
import { addDays, todayIn } from '#ui/components/organisms/calendar/calendar-dates';
import type { ControlSize } from '#ui/lib/field/field-shell';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import { DatePicker } from './date-picker.component';

const JANUARY_20 = `${new Date().getFullYear()}-01-20`;

const pad = (n: number) => String(n).padStart(2, '0');

function dayOfText(text: string): string | null {
  const at = new Date(text);
  if (Number.isNaN(at.getTime())) {
    return null;
  }
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

function textOfDay(day: string): string {
  const at = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)));
  return at.toLocaleDateString('en-US', { day: '2-digit', month: 'long', year: 'numeric' });
}

interface DemoProps {
  size?: ControlSize;
  invalid?: boolean;
  block?: boolean;
  filled?: boolean;
  presentation?: SurfacePresentation;
}

export function DatePickerDemo({
  size,
  invalid,
  block,
  filled,
  presentation,
}: Readonly<DemoProps>) {
  return (
    <Box w={block ? 320 : undefined} self="flex-start">
      <DatePicker.Root
        label="Date"
        defaultValue={filled ? JANUARY_20 : null}
        presentation={presentation}
      >
        <DatePicker.Trigger size={size} invalid={invalid} block={block} />
        <DatePicker.Popup size={size} />
      </DatePicker.Root>
    </Box>
  );
}

export function RangePicker() {
  return (
    <Field.Root label="Date Picker Range" w={300}>
      <DatePicker.Root
        label="Date Picker Range"
        range
        defaultValue={{ from: JANUARY_20, to: addDays(JANUARY_20, 20) }}
        presentation="panel"
      >
        <DatePicker.Trigger icon="calendar" />
        <DatePicker.Popup numberOfMonths={2} />
      </DatePicker.Root>
    </Field.Root>
  );
}

export function DateOfBirth() {
  return (
    <Field.Root label="Date of birth" w={260}>
      <DatePicker.Root label="Date of birth" placeholder="Select date" presentation="panel">
        <DatePicker.Trigger />
        <DatePicker.Popup caption="select" max={todayIn(undefined)} />
      </DatePicker.Root>
    </Field.Root>
  );
}

function useTypedDate(first: string) {
  const [date, setDate] = useState<string | null>(first);
  const [text, setText] = useState(() => textOfDay(first));
  const type = (next: string) => {
    setText(next);
    setDate(dayOfText(next) ?? date);
  };
  const pick = (next: string) => {
    setDate(next);
    setText(textOfDay(next));
  };
  return { date, text, type, pick };
}

export function TypedDate() {
  const { date, text, type, pick } = useTypedDate('2025-06-01');
  return (
    <Field.Root label="Subscription Date" w={280}>
      <DatePicker.Root
        label="Subscription Date"
        value={date}
        onValueChange={pick}
        presentation="panel"
      >
        <InputGroup.Root label="Subscription Date">
          <InputGroup.Input
            value={text}
            onValueChange={type}
            placeholder="June 01, 2025"
            physicalKeyboard
          />
          <InputGroup.Addon align="inline-end">
            <DatePicker.Trigger asChild>
              <InputGroup.IconButton icon="calendar" label="Select date" />
            </DatePicker.Trigger>
          </InputGroup.Addon>
        </InputGroup.Root>
        <DatePicker.Popup align="end" />
      </DatePicker.Root>
    </Field.Root>
  );
}

export function DateAndTime() {
  return (
    <Box row gap={16} align="flex-end">
      <Field.Root label="Date" w={220}>
        <DatePicker.Root label="Date" placeholder="Select date" presentation="panel">
          <DatePicker.Trigger block />
          <DatePicker.Popup caption="select" />
        </DatePicker.Root>
      </Field.Root>
      <Field.Root label="Time" w={140}>
        <Field.Input defaultValue="10:30:00" physicalKeyboard />
      </Field.Root>
    </Box>
  );
}
