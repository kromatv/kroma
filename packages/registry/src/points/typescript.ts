import type { PointsFile } from './file.ts';
import { type Expr, type Primitive, parseExpr } from './expr.ts';
import { fieldSpec, type Fields, shapeOf } from './model.ts';

type Types = PointsFile['types'];

const PRIMITIVE_TYPES: Record<Primitive, string> = {
  string: 'string',
  bool: 'boolean',
  u8: 'number',
  u16: 'number',
  u32: 'number',
  u64: 'number',
  i32: 'number',
  i64: 'number',
  f32: 'number',
  f64: 'number',
  json: 'unknown',
  unit: 'null',
  bytes: 'Uint8Array',
};

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

const keyOf = (key: string): string => (IDENTIFIER.test(key) ? key : JSON.stringify(key));

const WRAPPED: Record<Exclude<Expr['kind'], 'primitive' | 'ref'>, (inner: string) => string> = {
  optional: (inner) => `${inner} | null`,
  list: (inner) => `ReadonlyArray<${inner}>`,
  map: (inner) => `Readonly<Record<string, ${inner}>>`,
};

function exprType(expr: Expr, types: Types): string {
  if (expr.kind === 'primitive') {
    return PRIMITIVE_TYPES[expr.name];
  }
  if (expr.kind === 'ref') {
    return typeScriptOf(types, expr.name);
  }
  return WRAPPED[expr.kind](exprType(expr.of, types));
}

function fieldType(key: string, text: string, types: Types): string {
  const expr = parseExpr(text);
  const optional = expr?.kind === 'optional' ? '?' : '';
  return `${keyOf(key)}${optional}: ${expr ? exprType(expr, types) : 'unknown'}`;
}

function structType(fields: Fields, types: Types): string {
  const members = Object.entries(fields).map(([key, field]) =>
    fieldType(key, fieldSpec(field).type, types),
  );
  return members.length === 0 ? 'Record<never, never>' : `{ ${members.join('; ')} }`;
}

/** The TypeScript a named type of a checked contract reads as, written
 *  inline: a struct as an object type whose `T?` fields may be left out or
 *  null, an enum as its string values, and anything else as `unknown`. */
export function typeScriptOf(types: Types, name: string): string {
  const def = types[name];
  const shape = def ? shapeOf(def) : null;
  if (shape?.shape === 'struct') {
    return structType(shape.fields, types);
  }
  if (shape?.shape === 'enum') {
    return shape.values.map((value) => JSON.stringify(value)).join(' | ');
  }
  return 'unknown';
}
