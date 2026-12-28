import type { EngineField, ModuleConfigForm, ModuleConfigValue } from '@kromatv/client/modules';

type Draft = Record<string, string>;

function textOf(field: EngineField, value: ModuleConfigValue | undefined): string {
  if (value !== undefined) {
    return String(value);
  }
  if (field.type === 'number') {
    return String(field.min ?? 0);
  }
  return field.type === 'bool' ? 'false' : '';
}

const VALUE_OF: Record<EngineField['type'], (text: string) => ModuleConfigValue> = {
  bool: (text) => text === 'true',
  number: Number,
  string: (text) => text,
  select: (text) => text,
};

/** What the form's controls start from: each setting's value as text, and every
 *  secret empty, since the server never sends one back. */
export function draftOf(form: ModuleConfigForm): Draft {
  return Object.fromEntries(form.fields.map((f) => [f.key, textOf(f, form.values[f.key])]));
}

/** The settings the admin changed, each as the value its type holds. */
export function patchOf(
  fields: readonly EngineField[],
  before: Draft,
  draft: Draft,
): Record<string, ModuleConfigValue> {
  return Object.fromEntries(
    fields
      .filter((f) => draft[f.key] !== before[f.key])
      .map((f) => [f.key, VALUE_OF[f.type](textOf(f, draft[f.key]))]),
  );
}

/** The fields as the form draws them: a secret already set says so where its
 *  value would be, with `whenSet`. */
export function shownFields(form: ModuleConfigForm, whenSet: string): EngineField[] {
  return form.fields.map((f) => (form.secrets[f.key] ? { ...f, placeholder: whenSet } : f));
}
