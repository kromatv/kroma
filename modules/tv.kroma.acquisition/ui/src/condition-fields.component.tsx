import { Box, Field, Select, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { factLabel } from './fact-labels';
import { NOT_LISTED } from './not-listed';
import { typedCount, typedNumber } from './typed-number';
import { useTypedText } from './use-typed-text.hook';

interface EntryProps {
  label: string;
  placeholder: string;
  value: string;
  onPick: (next: string) => void;
}

export function Entry({ label, placeholder, value, onPick }: Readonly<EntryProps>) {
  return (
    <Field.Root label={label} size="sm" value={value} onValueChange={onPick}>
      <Field.Input placeholder={placeholder} />
    </Field.Root>
  );
}

interface CountProps {
  label: string;
  placeholder: string;
  value: number | null;
  onPick: (next: number | null) => void;
}

export function Count({ label, placeholder, value, onPick }: Readonly<CountProps>) {
  const typed = useTypedText(String(value ?? ''), (text) => onPick(typedCount(text)));
  return (
    <Field.Root label={label} size="sm" invalid={Number.isNaN(typedNumber(typed.value))} {...typed}>
      <Field.Input type="number" placeholder={placeholder} />
    </Field.Root>
  );
}

interface ChoiceProps<Option extends string> {
  label: string;
  anyLabel?: string;
  options: readonly Option[];
  value: Option | null;
  labelOf?: (option: Option) => string;
  onPick: (next: Option | null) => void;
}

export function Choice<Option extends string>({
  label,
  anyLabel,
  options,
  value,
  labelOf = factLabel,
  onPick,
}: Readonly<ChoiceProps<Option>>) {
  return (
    <Labelled label={label}>
      <Select.Root
        label={label}
        value={value ?? NOT_LISTED}
        onValueChange={(next) => onPick(options.find((option) => option === next) ?? null)}
      >
        <Select.Trigger size="sm" block />
        {anyLabel ? <Select.Item value={NOT_LISTED} label={anyLabel} /> : null}
        {options.map((option) => (
          <Select.Item key={option} value={option} label={labelOf(option)} />
        ))}
      </Select.Root>
    </Labelled>
  );
}

export function Labelled({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <Box gap={6}>
      <Text variant="meta" color="textMuted">
        {label}
      </Text>
      {children}
    </Box>
  );
}
