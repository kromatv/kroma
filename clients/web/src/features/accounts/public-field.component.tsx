import { Field } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';

type PublicFieldProps = Omit<ComponentProps<typeof Field.Input>, 'placeholder'> & { label: string };

/** A field of a public form, named by its placeholder alone on screen. */
export function PublicField({ label, ...input }: Readonly<PublicFieldProps>) {
  return (
    <Field.Root w="100%" size="md" label={label} hideLabel>
      <Field.Input placeholder={label} {...input} />
    </Field.Root>
  );
}
