import { type ReactNode, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Divider } from '#ui/components/atoms/divider';
import { Text } from '#ui/components/atoms/text';
import { Field } from '#ui/components/molecules/field';
import { styles } from '#ui/core';
import { useStyleScope } from '#ui/core/style-context';
import type { Radius } from '#ui/core/tokens/layout';
import { CONTROL, type ControlSize, controlRadius } from '#ui/lib/field/field-shell';
import type { CalendarRange } from './calendar-control.hook';
import { addDays, monthOf, todayIn, weekdayOf } from './calendar-dates';
import { Calendar } from './calendar.component';

const PAD = 12;
const YEAR = new Date().getFullYear();

const dayOf = (month: number, day: number) =>
  `${YEAR}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const BOOKED = new Set(Array.from({ length: 15 }, (_, at) => addDays(dayOf(1, 12), at)));

const PRESETS: readonly { label: string; days: number }[] = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'In a week', days: 7 },
  { label: 'In 2 weeks', days: 14 },
];

const ZONES = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'];

const s = styles({ preset: { grow: 1 } });

export function Framed({
  size = 'md',
  children,
}: Readonly<{ size?: ControlSize; children: ReactNode }>) {
  const inner = controlRadius(CONTROL[size], useStyleScope());
  const outer: Radius = typeof inner === 'number' ? inner + PAD : `calc(${inner} + ${PAD}px)`;
  return (
    <Box self="flex-start" p={PAD} gap={PAD} radius={outer} bg="surface1" border="border">
      {children}
    </Box>
  );
}

export function RangeCalendar() {
  const [span, setSpan] = useState<CalendarRange>({
    from: dayOf(1, 12),
    to: addDays(dayOf(1, 12), 30),
  });
  return (
    <Framed>
      <Calendar.Root range value={span} onValueChange={setSpan} numberOfMonths={2} />
    </Framed>
  );
}

function Preset({
  label,
  days,
  onChoose,
}: Readonly<{ label: string; days: number; onChoose: (days: number) => void }>) {
  return (
    <Button
      variant="outline"
      size="sm"
      label={label}
      style={s.preset}
      onPress={() => onChoose(days)}
    />
  );
}

export function WithPresets() {
  const [date, setDate] = useState(() => dayOf(2, 12));
  const [month, setMonth] = useState(() => monthOf(todayIn(undefined)));
  const choose = (days: number) => {
    const next = addDays(todayIn(undefined), days);
    setDate(next);
    setMonth(monthOf(next));
  };
  return (
    <Framed>
      <Calendar.Root
        value={date}
        onValueChange={setDate}
        month={month}
        onMonthChange={setMonth}
        fixedWeeks
      />
      <Divider />
      <Box row wrap gap={8} maxW={7 * CONTROL.md.height}>
        {PRESETS.map((preset) => (
          <Preset key={preset.days} label={preset.label} days={preset.days} onChoose={choose} />
        ))}
      </Box>
    </Framed>
  );
}

export function WithTime() {
  return (
    <Framed>
      <Calendar.Root defaultValue={`${monthOf(todayIn(undefined))}-12`} />
      <Divider />
      <Field.Root label="Start Time">
        <Field.Input icon="clock" defaultValue="10:30:00" />
      </Field.Root>
      <Field.Root label="End Time">
        <Field.Input icon="clock" defaultValue="12:30:00" />
      </Field.Root>
    </Framed>
  );
}

const isBooked = (date: string) => BOOKED.has(date);

export function BookedDates() {
  return (
    <Framed>
      <Calendar.Root defaultValue={dayOf(1, 6)} unavailable={isBooked} />
    </Framed>
  );
}

const priceOf = (date: string) => (weekdayOf(date) % 6 === 0 ? '$120' : '$100');

export function PricedDays() {
  return (
    <Framed size="tv">
      <Calendar.Root
        range
        size="tv"
        caption="select"
        defaultValue={{ from: dayOf(12, 8), to: addDays(dayOf(12, 8), 10) }}
        dayHint={priceOf}
      />
    </Framed>
  );
}

function Zoned({ zone }: Readonly<{ zone: string }>) {
  return (
    <Framed>
      <Text variant="label">{zone}</Text>
      <Calendar.Root timeZone={zone} />
    </Framed>
  );
}

export function TodayByZone() {
  return (
    <Box row wrap gap={24}>
      {ZONES.map((zone) => (
        <Zoned key={zone} zone={zone} />
      ))}
    </Box>
  );
}

export function InYourZone() {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Framed>
      <Calendar.Root timeZone={zone} defaultValue={todayIn(zone)} />
    </Framed>
  );
}
