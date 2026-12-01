import type { Field, MethodDef, PointsFile, TypeDef } from './file.ts';

/** A struct's field as the file writes it, in its long form. */
export interface FieldSpec {
  type: string;
  aliases: string[];
  omit: 'none' | 'empty' | null;
}

export function fieldSpec(field: Field): FieldSpec {
  if (typeof field === 'string') {
    return { type: field, aliases: [], omit: null };
  }
  return { type: field.type, aliases: field.aliases ?? [], omit: field.omit ?? null };
}

/** The fields of a struct type, or of a union variant written inline. */
export type Fields = Readonly<Record<string, Field>>;

/** A union variant: `unit`, an expression, or fields written inline. */
export type Variant = string | { fields: Fields };

/** The three shapes a named type takes, told apart. */
export type Shape =
  | { shape: 'struct'; fields: Fields }
  | { shape: 'enum'; values: readonly string[]; other: string }
  | {
      shape: 'union';
      variants: Readonly<Record<string, Variant>>;
      tag: string | null;
      other: string | null;
    };

export function shapeOf(def: TypeDef): Shape {
  if ('fields' in def) {
    return { shape: 'struct', fields: def.fields };
  }
  if ('enum' in def) {
    return { shape: 'enum', values: def.enum, other: def.other };
  }
  return { shape: 'union', variants: def.union, tag: def.tag ?? null, other: def.other ?? null };
}

/** The axum body limit a method without `limits.askBytes` gets. */
export const DEFAULT_ASK_BYTES = 2 * 1024 * 1024;

export const envelopeOf = (method: MethodDef): string => method.envelope ?? 'result';
export const askBytesOf = (method: MethodDef): number =>
  method.limits?.askBytes ?? DEFAULT_ASK_BYTES;

/** Every method of the file with the point it belongs to. */
export function methodsOf(file: PointsFile): { point: string; name: string; method: MethodDef }[] {
  return Object.entries(file.points).flatMap(([point, contract]) =>
    Object.entries(contract.methods).map(([name, method]) => ({ point, name, method })),
  );
}
