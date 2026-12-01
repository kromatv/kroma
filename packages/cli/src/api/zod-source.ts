import type { JsonSchema } from './api-table';

const REF = '#/types/';

const SCALARS: Record<string, string> = {
  string: 'z.string()',
  integer: 'z.number().int()',
  number: 'z.number()',
  boolean: 'z.boolean()',
  null: 'z.null()',
};

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** The type a `$ref` names, or null for a schema written out in place. */
export function refName(schema: JsonSchema): string | null {
  return schema.$ref?.startsWith(REF) ? schema.$ref.slice(REF.length) : null;
}

/** `text` as a single-quoted TypeScript string. */
export function quoted(text: string): string {
  const escaped = text.replaceAll('\\', String.raw`\\`).replaceAll("'", String.raw`\'`);
  return `'${escaped}'`;
}

function key(name: string): string {
  return IDENTIFIER.test(name) ? name : quoted(name);
}

function nullableOf(schema: JsonSchema): JsonSchema | null {
  const [first, second, ...rest] = schema.anyOf ?? [];
  if (!first || !second || rest.length > 0) {
    return null;
  }
  if (second.type === 'null') {
    return first;
  }
  return first.type === 'null' ? second : null;
}

function absentSource(property: JsonSchema): string {
  const inner = nullableOf(property);
  return inner ? `${zodSource(inner)}.nullish()` : `${zodSource(property)}.optional()`;
}

function objectSource(schema: JsonSchema): string {
  const required = new Set(schema.required ?? []);
  const fields = Object.entries(schema.properties ?? {}).map(
    ([name, property]) =>
      `${key(name)}: ${required.has(name) ? zodSource(property) : absentSource(property)}`,
  );
  return fields.length ? `z.object({ ${fields.join(', ')} })` : 'z.object({})';
}

function composedSource(schema: JsonSchema): string | null {
  const ref = refName(schema);
  if (ref) {
    return ref;
  }
  if (schema.enum) {
    return `z.enum([${schema.enum.map(quoted).join(', ')}])`;
  }
  const nullable = nullableOf(schema);
  if (nullable) {
    return `${zodSource(nullable)}.nullable()`;
  }
  if (schema.anyOf) {
    return `z.union([${schema.anyOf.map(zodSource).join(', ')}])`;
  }
  return null;
}

/** The zod expression that parses what `schema` describes. A `$ref` is the
 *  name of the schema declared for that type. */
export function zodSource(schema: JsonSchema): string {
  const composed = composedSource(schema);
  if (composed) {
    return composed;
  }
  switch (schema.type) {
    case 'array':
      return `z.array(${schema.items ? zodSource(schema.items) : 'z.unknown()'})`;
    case 'object':
      return schema.additionalProperties
        ? `z.record(z.string(), ${zodSource(schema.additionalProperties)})`
        : objectSource(schema);
    case undefined:
      return 'z.unknown()';
    default:
      return SCALARS[schema.type] ?? 'z.unknown()';
  }
}

/** The names of the types `schema` refers to, directly or inside it. */
export function refsOf(schema: JsonSchema): string[] {
  const ref = refName(schema);
  const nested = [
    schema.items,
    schema.additionalProperties,
    ...Object.values(schema.properties ?? {}),
    ...(schema.anyOf ?? []),
  ].filter((inner) => inner !== undefined);
  return [...(ref ? [ref] : []), ...nested.flatMap(refsOf)];
}
