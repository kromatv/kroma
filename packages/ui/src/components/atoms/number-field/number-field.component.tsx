import { TextField, type TextFieldProps } from '#ui/components/atoms/text-field';
import { style } from '#ui/core';
import { NumberFieldSteps } from './number-field-steps.component';
import { useNumberEntry } from './use-number-entry.hook';

interface NumberFieldProps extends Omit<
  TextFieldProps,
  'value' | 'defaultValue' | 'onValueChange' | 'type' | 'trailing'
> {
  value: number;
  onValueChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
}

/** The numeric entry, in a <Field> entry's well, with a stacked stepper pair: on a
 *  television the only way to change the value. Blur clamps to the bounds and
 *  rewrites the text to the number stored, so it never shows 15 while holding 64. */
function NumberField({
  value,
  onValueChange,
  min,
  max,
  step,
  autoFocus = false,
  ...field
}: Readonly<NumberFieldProps>) {
  const { text, edit, settle, nudge } = useNumberEntry({ value, onValueChange, min, max, step });
  return (
    <TextField
      {...field}
      type="number"
      autoFocus={autoFocus}
      value={text}
      onValueChange={edit}
      onBlur={settle}
      textStyle={TABULAR}
      trailing={
        <NumberFieldSteps value={value} min={min} max={max} size={field.size} onNudge={nudge} />
      }
      // A physical keyboard steps with the arrows, the way a native number
      // input does. On the container, where react-native-web delivers the
      // bubbled event from the focused entry.
      onKeyDown={({ nativeEvent: { key } }) => {
        if (key === 'ArrowUp') {
          nudge(1);
        } else if (key === 'ArrowDown') {
          nudge(-1);
        }
      }}
    />
  );
}

// Digits that keep their width, so 99 -> 100 does not make the box breathe.
const TABULAR = style({ fontVariant: ['tabular-nums'] });

export type { NumberFieldProps };
export { NumberField };
