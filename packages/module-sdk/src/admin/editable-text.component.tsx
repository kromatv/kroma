import { Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import { INLINE_FIELD_WIDTH } from './setting-widths';

export function EditableText({
  label,
  value,
  onCommit,
}: Readonly<{ label: string; value: string; onCommit: (v: string) => void }>) {
  const [v, setV] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setV(value);
  }
  return (
    <Field.Root label={label} hideLabel value={v} onValueChange={setV} w={INLINE_FIELD_WIDTH}>
      <Field.Input
        onBlur={() => {
          if (v !== value) {
            onCommit(v);
          }
        }}
      />
    </Field.Root>
  );
}
