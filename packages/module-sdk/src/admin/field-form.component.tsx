import type { EngineField } from '@kromatv/client/modules';
import { Field, NumberField, Select, Switch } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useT } from '../scope';
import { fieldIcon } from './field-icon';

type ControlProps = Readonly<{
  field: EngineField;
  label: string;
  value: string;
  onChange: (value: string) => void;
}>;

function TextControl({ field, value, onChange }: ControlProps) {
  return (
    <Field.Input
      type={field.secret ? 'password' : 'text'}
      icon={fieldIcon(field)}
      placeholder={field.placeholder}
      value={value}
      onValueChange={onChange}
    />
  );
}

function SelectControl({ field, label, value, onChange }: ControlProps) {
  const options = field.options ?? [];
  const all = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Select.Root label={label} value={value} onValueChange={onChange}>
      <Select.Trigger block />
      {all.map((o) => (
        <Select.Item key={o} value={o}>
          {o}
        </Select.Item>
      ))}
    </Select.Root>
  );
}

function BoolControl({ label, value, onChange }: ControlProps) {
  return (
    <Switch label={label} checked={value === 'true'} onCheckedChange={(on) => onChange(`${on}`)} />
  );
}

function NumberControl({ field, label, value, onChange }: ControlProps) {
  const n = Number(value);
  return (
    <NumberField
      label={label}
      value={Number.isFinite(n) ? n : 0}
      min={field.min}
      max={field.max}
      onValueChange={(next) => onChange(`${next}`)}
    />
  );
}

const CONTROLS: Record<EngineField['type'], (props: ControlProps) => ReactNode> = {
  string: TextControl,
  select: SelectControl,
  bool: BoolControl,
  number: NumberControl,
};

function FormField({ field, value, onChange }: Omit<ControlProps, 'label'>) {
  const t = useT();
  const label = t(field.label);
  const Control = CONTROLS[field.type];
  return (
    <Field.Root label={label}>
      <Control field={field} label={label} value={value} onChange={onChange} />
      {field.help ? <Field.Hint>{t(field.help)}</Field.Hint> : null}
    </Field.Root>
  );
}

/** A controlled form over declared fields: an engine's add form, or a module's
 * settings. A value is a string whatever its field's type: a `bool` holds
 * `'true'` or `'false'`, a `number` its decimal text. Every label and help line
 * resolves through `t()`, so a field key like `field.url` localizes while a
 * proper-noun engine label (`Transmission`) passes through unchanged. A select
 * keeps its current value selectable even when the options no longer name it. */
export function FieldForm({
  fields,
  values,
  onChange,
}: Readonly<{
  fields: EngineField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}>) {
  return (
    <>
      {fields.map((f) => (
        <FormField
          key={f.key}
          field={f}
          value={values[f.key] ?? ''}
          onChange={(v) => onChange(f.key, v)}
        />
      ))}
    </>
  );
}
