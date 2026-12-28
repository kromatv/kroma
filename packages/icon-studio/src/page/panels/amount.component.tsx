import { Field, Slider, Text } from '@kromatv/ui/kit';
import { useIcon } from '../state/studio-context';

interface AmountProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}

/** One number of the design: its name, what it is now and a slider. */
export function Amount({ label, value, unit = '', onChange, ...range }: Readonly<AmountProps>) {
  const { settle } = useIcon();
  return (
    <Field.Root label={label}>
      <Field.Actions>
        <Text variant="meta" color="textDim">
          {`${value}${unit}`}
        </Text>
      </Field.Actions>
      <Slider
        label={label}
        {...range}
        size="sm"
        value={[value]}
        onValueChange={([next = value]) => onChange(next)}
        onValueCommit={settle}
      />
    </Field.Root>
  );
}
