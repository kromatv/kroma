import type { MethodDef, PointsFile } from './file.ts';
import { type Expr, type Primitive, parseExpr } from './expr.ts';
import {
  envelopeOf,
  fieldSpec,
  type Fields,
  methodsOf,
  type Shape,
  shapeOf,
  type Variant,
} from './model.ts';

interface Scope {
  types: PointsFile['types'];
  at: string;
}

type Union = Extract<Shape, { shape: 'union' }>;

type Example = NonNullable<MethodDef['examples']>[number];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isEmpty = (value: unknown): boolean =>
  value === null || value === undefined || (isObject(value) && Object.keys(value).length === 0);

const FITS: Record<Primitive, (value: unknown) => boolean> = {
  string: (v) => typeof v === 'string',
  bool: (v) => typeof v === 'boolean',
  u8: (v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 0xff,
  u16: (v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 0xffff,
  u32: (v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 0xff_ff_ff_ff,
  u64: (v) => Number.isInteger(v) && Number(v) >= 0,
  i32: (v) => Number.isInteger(v) && Math.abs(Number(v)) <= 0x80_00_00_00,
  i64: (v) => Number.isInteger(v),
  f32: (v) => typeof v === 'number',
  f64: (v) => typeof v === 'number',
  json: () => true,
  unit: isEmpty,
  bytes: () => true,
};

const within = (scope: Scope, step: string): Scope => ({ ...scope, at: `${scope.at}${step}` });

const mismatch = (scope: Scope, value: unknown, wanted: string): string[] => [
  `${scope.at}: ${JSON.stringify(value) ?? 'nothing'} is not ${wanted}`,
];

function parsed(text: string, value: unknown, scope: Scope): string[] {
  const expr = parseExpr(text);
  return expr ? valueProblems(value, expr, scope) : [];
}

function structProblems(value: unknown, fields: Fields, scope: Scope): string[] {
  if (!isObject(value)) {
    return mismatch(scope, value, 'an object');
  }
  const wire = new Map<string, string>();
  for (const [key, field] of Object.entries(fields)) {
    const spec = fieldSpec(field);
    for (const name of [key, ...spec.aliases]) {
      wire.set(name, spec.type);
    }
  }
  return Object.entries(value).flatMap(([key, inner]) => {
    const type = wire.get(key);
    const at = within(scope, `.${key}`);
    return type === undefined
      ? [`${at.at}: the contract has no such key`]
      : parsed(type, inner, at);
  });
}

function variantProblems(body: Variant, payload: unknown, scope: Scope): string[] {
  return typeof body === 'string'
    ? parsed(body, payload, scope)
    : structProblems(payload, body.fields, scope);
}

function externalProblems(value: unknown, union: Union, scope: Scope): string[] {
  if (typeof value === 'string') {
    return union.variants[value] === 'unit' ? [] : mismatch(scope, value, 'a unit variant');
  }
  const [entry, ...more] = isObject(value) ? Object.entries(value) : [];
  const body = entry ? union.variants[entry[0]] : undefined;
  if (!entry || more.length > 0 || body === undefined) {
    return mismatch(scope, value, 'one variant');
  }
  return variantProblems(body, entry[1], within(scope, `.${entry[0]}`));
}

function taggedProblems(value: unknown, union: Union, scope: Scope): string[] {
  const tag = String(union.tag);
  if (!isObject(value)) {
    return mismatch(scope, value, 'an object');
  }
  const { [tag]: name, ...rest } = value;
  const body = typeof name === 'string' ? union.variants[name] : undefined;
  return body === undefined
    ? mismatch(within(scope, `.${tag}`), name, 'a variant')
    : variantProblems(body, rest, scope);
}

function refProblems(value: unknown, name: string, scope: Scope): string[] {
  const def = scope.types[name];
  if (!def) {
    return [];
  }
  const shape = shapeOf(def);
  if (shape.shape === 'struct') {
    return structProblems(value, shape.fields, scope);
  }
  if (shape.shape === 'enum') {
    const known = typeof value === 'string' && shape.values.includes(value);
    return known ? [] : mismatch(scope, value, `one of ${name}'s values`);
  }
  return shape.tag === null
    ? externalProblems(value, shape, scope)
    : taggedProblems(value, shape, scope);
}

function listProblems(value: unknown, of: Expr, scope: Scope): string[] {
  return Array.isArray(value)
    ? value.flatMap((item, i) => valueProblems(item, of, within(scope, `[${i}]`)))
    : mismatch(scope, value, 'a list');
}

function mapProblems(value: unknown, of: Expr, scope: Scope): string[] {
  return isObject(value)
    ? Object.entries(value).flatMap(([key, item]) =>
        valueProblems(item, of, within(scope, `.${key}`)),
      )
    : mismatch(scope, value, 'a map');
}

function valueProblems(value: unknown, expr: Expr, scope: Scope): string[] {
  if (expr.kind === 'optional') {
    return value === null || value === undefined ? [] : valueProblems(value, expr.of, scope);
  }
  if (expr.kind === 'primitive') {
    return FITS[expr.name](value) ? [] : mismatch(scope, value, expr.name);
  }
  if (expr.kind === 'ref') {
    return refProblems(value, expr.name, scope);
  }
  return expr.kind === 'list'
    ? listProblems(value, expr.of, scope)
    : mapProblems(value, expr.of, scope);
}

function askProblems(method: MethodDef, example: Example, scope: Scope): string[] {
  if (example.ask === undefined) {
    return [];
  }
  if (method.ask === undefined) {
    return isEmpty(example.ask) ? [] : [`${scope.at}: the method takes no ask`];
  }
  return parsed(method.ask, example.ask, within(scope, ' ask'));
}

function answerProblems(method: MethodDef, example: Example, scope: Scope): string[] {
  if (example.answer === undefined || envelopeOf(method) === 'bytes') {
    return [];
  }
  return parsed(method.answer, example.answer, within(scope, ' answer'));
}

/** Where a method's examples do not fit it: a key the contract does not
 *  declare, a value of the wrong type, or an ask given to a method that takes
 *  none. Missing keys are fine, as they are on the wire. */
export function exampleProblems(file: PointsFile): string[] {
  return methodsOf(file).flatMap(({ point, name, method }) =>
    (method.examples ?? []).flatMap((example, i) => {
      const scope: Scope = { types: file.types, at: `${point}/${name} example ${i + 1}` };
      return askProblems(method, example, scope).concat(answerProblems(method, example, scope));
    }),
  );
}
