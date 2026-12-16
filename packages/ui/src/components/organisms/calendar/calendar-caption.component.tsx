import { Box } from '#ui/components/atoms/box';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { Select } from '#ui/components/organisms/select';
import { CONTROL, type ControlSize } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { useTDefault } from '#ui/services/i18n';
import { useCalendarDays, useCalendarView } from './calendar-context';

const PICKER: Record<ControlSize, ControlSize> = { sm: 'sm', md: 'sm', tv: 'md' };

const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] as const;

interface CaptionProps {
  month: string;
  at: number;
}

function MonthSelect({ month, at }: Readonly<CaptionProps>) {
  const { page, show } = useCalendarView('Caption');
  const { size, names, disabled } = useCalendarDays('Caption');
  const t = useTDefault();
  const year = month.slice(0, 4);
  return (
    <Select.Root
      label={t('calendar.month')}
      value={month.slice(5, 7)}
      onValueChange={(next) => show(`${year}-${next}`, at)}
      disabled={disabled}
    >
      <Select.Trigger size={PICKER[size]} />
      {MONTHS.map((number) => (
        <Select.Item key={number} value={number} disabled={!page.allowed(`${year}-${number}`)}>
          {names.monthName(`${year}-${number}`)}
        </Select.Item>
      ))}
    </Select.Root>
  );
}

function YearSelect({ month, at }: Readonly<CaptionProps>) {
  const { page, show } = useCalendarView('Caption');
  const { size, names, disabled } = useCalendarDays('Caption');
  const t = useTDefault();
  const number = month.slice(5, 7);
  return (
    <Select.Root
      label={t('calendar.year')}
      value={month.slice(0, 4)}
      onValueChange={(next) => show(`${next}-${number}`, at)}
      disabled={disabled}
    >
      <Select.Trigger size={PICKER[size]} />
      {page.years.map((year) => (
        <Select.Item key={year} value={year}>
          {names.count(Number(year))}
        </Select.Item>
      ))}
    </Select.Root>
  );
}

function Title({ month, at }: Readonly<CaptionProps>) {
  const { caption } = useCalendarView('Caption');
  const { names } = useCalendarDays('Caption');
  if (caption === 'select') {
    return (
      <Box row gap={8}>
        <MonthSelect month={month} at={at} />
        <YearSelect month={month} at={at} />
      </Box>
    );
  }
  return (
    <Text variant="label" accessibilityRole="header">
      {names.caption(month)}
    </Text>
  );
}

function Turn({ step }: Readonly<{ step: -1 | 1 }>) {
  const { page, previous, next } = useCalendarView('Caption');
  const { size, disabled } = useCalendarDays('Caption');
  const t = useTDefault();
  const back = step === -1;
  return (
    <IconButton
      icon={back ? 'chevron-left' : 'chevron-right'}
      label={t(back ? 'calendar.previous' : 'calendar.next')}
      control={size}
      variant="ghost"
      disabled={disabled || !(back ? page.canPrevious : page.canNext)}
      onPress={back ? previous : next}
    />
  );
}

/** A month's heading: its name, with the arrows that turn the page at the ends
 *  of the row of months. */
function Caption({ month, at }: Readonly<CaptionProps>) {
  const { page } = useCalendarView('Caption');
  const { size } = useCalendarDays('Caption');
  const room = <Box w={CONTROL[size].height} />;
  return (
    <FocusRegion>
      <Box
        row
        align="center"
        justify="space-between"
        gap={CONTROL[size].gap / 2}
        pb={CONTROL[size].gap}
      >
        {at === 0 ? <Turn step={-1} /> : room}
        <Title month={month} at={at} />
        {at === page.months.length - 1 ? <Turn step={1} /> : room}
      </Box>
    </FocusRegion>
  );
}

export { Caption };
