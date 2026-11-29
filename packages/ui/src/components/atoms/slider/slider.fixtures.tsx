import { useState } from 'react';
import { Text } from '#ui/components/atoms/text';
import { Field } from '#ui/components/molecules/field';
import { Slider } from './slider.component';

export function Temperature() {
  const [value, setValue] = useState<readonly number[]>([0.3, 0.7]);
  return (
    <Field.Root label="Temperature">
      <Field.Actions>
        <Text variant="meta" color="textDim">
          {value.join(', ')}
        </Text>
      </Field.Actions>
      <Slider
        label="Temperature"
        value={value}
        onValueChange={setValue}
        min={0}
        max={1}
        step={0.1}
      />
    </Field.Root>
  );
}
