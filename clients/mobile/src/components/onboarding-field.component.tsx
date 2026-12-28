import { Field, type FieldRootProps, type IconName, RING_ROOM } from '@kromatv/ui/kit';

interface OnboardingFieldProps extends Pick<FieldRootProps, 'label' | 'value' | 'onValueChange'> {
  icon: IconName;
  example: string;
  hint?: string;
  error: string | null;
  onSubmit(): void;
}

/** The one address a gate asks for, ready to be typed: its name over it, what
 *  helps or what went wrong under it, both clear of the ring around it. */
export function OnboardingField({
  icon,
  example,
  hint,
  error,
  onSubmit,
  ...field
}: Readonly<OnboardingFieldProps>) {
  return (
    <Field.Root {...field} error={error ?? undefined} gap={RING_ROOM}>
      <Field.Input
        type="url"
        autoComplete="url"
        icon={icon}
        placeholder={example}
        autoFocus
        onSubmit={onSubmit}
      />
      <Field.Hint>{hint}</Field.Hint>
    </Field.Root>
  );
}
