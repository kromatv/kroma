import { useT } from '@kromatv/module-sdk';
import { Box, Button, ButtonGroup, Field, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { limitIn, UNLIMITED } from './engine-limits';

const STRETCH = { alignSelf: 'stretch' } as const;

interface CeilingFieldProps {
  label: string;
  unit: string;
  value: number;
  whenOn: number;
  onValueChange: (next: number) => void;
}

/** One limit, and the button that lifts it. Set again, it takes back the number
 *  it had, or `whenOn` when it never had one. */
export function CeilingField(props: Readonly<CeilingFieldProps>) {
  const { label, value, whenOn, onValueChange } = props;
  const t = useT();
  const limited = value > UNLIMITED;
  const [previous, setPrevious] = useState(limited ? value : whenOn);

  const toggle = () => {
    if (limited) {
      setPrevious(value);
    }
    onValueChange(limited ? UNLIMITED : previous);
  };

  return (
    <Box gap={6}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <ButtonGroup.Root label={label} size="sm" style={STRETCH}>
        <LimitInput {...props} />
        <Button
          variant="outline"
          icon="infinity"
          label={t('downloads.unlimited')}
          active={!limited}
          pressed={!limited}
          onPress={toggle}
        />
      </ButtonGroup.Root>
    </Box>
  );
}

function LimitInput({ label, unit, value, onValueChange }: Readonly<CeilingFieldProps>) {
  const t = useT();
  const limited = value > UNLIMITED;
  return (
    <Field.Root
      label={label}
      hideLabel
      flex
      minW={0}
      value={limited ? String(value) : ''}
      onValueChange={(next) => onValueChange(limitIn(next))}
    >
      <Field.Input
        placeholder={t('downloads.unlimited')}
        readOnly={!limited}
        selectOnFocus
        trailing={
          limited ? (
            <Text variant="meta" color="text/35">
              {unit}
            </Text>
          ) : undefined
        }
      />
    </Field.Root>
  );
}
