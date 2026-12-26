import { slotAt } from './compat.ts';
import type { PointsFile, TypeDef } from './file.ts';
import { type Expr, type Primitive, parseExpr, refsOf } from './expr.ts';
import { envelopeOf, fieldSpec, type Fields, methodsOf, type Shape, shapeOf } from './model.ts';
import { exampleProblems } from './values.ts';

const RESERVED = new Set(['Point', 'Peer', 'Provider', 'POINT']);

type Union = Extract<Shape, { shape: 'union' }>;

type Role = 'ask' | 'answer' | 'bytes-answer' | 'field' | 'variant';

interface Slot {
  at: string;
  text: string;
  role: Role;
}

function primitivesIn(expr: Expr): Primitive[] {
  if (expr.kind === 'primitive') {
    return [expr.name];
  }
  return expr.kind === 'ref' ? [] : primitivesIn(expr.of);
}

function fieldSlots(at: string, fields: Fields): Slot[] {
  return Object.entries(fields).map(([key, field]) => ({
    at: `${at}.${key}`,
    text: fieldSpec(field).type,
    role: 'field',
  }));
}

function typeSlots(file: PointsFile): Slot[] {
  return Object.entries(file.types).flatMap(([name, def]): Slot[] => {
    const shape = shapeOf(def);
    if (shape.shape === 'struct') {
      return fieldSlots(name, shape.fields);
    }
    if (shape.shape === 'enum') {
      return [];
    }
    return Object.entries(shape.variants).flatMap(([variant, body]) =>
      typeof body === 'string'
        ? [{ at: `${name}.${variant}`, text: body, role: 'variant' }]
        : fieldSlots(`${name}.${variant}`, body.fields),
    );
  });
}

function methodSlots(file: PointsFile): Slot[] {
  return methodsOf(file).flatMap(({ point, name, method }) => {
    const at = `${point}/${name}`;
    const answer: Role = envelopeOf(method) === 'bytes' ? 'bytes-answer' : 'answer';
    const slots: Slot[] = [{ at: `${at} answer`, text: method.answer, role: answer }];
    if (method.ask !== undefined) {
      slots.unshift({ at: `${at} ask`, text: method.ask, role: 'ask' });
    }
    return slots;
  });
}

const bareName = (expr: Expr): Primitive | null => (expr.kind === 'primitive' ? expr.name : null);

function unitProblem(slot: Slot, expr: Expr): string | null {
  const whole = slot.role === 'answer' || slot.role === 'variant';
  if (!primitivesIn(expr).includes('unit') || (whole && bareName(expr) === 'unit')) {
    return null;
  }
  return `${slot.at}: "unit" is only a whole answer or a union variant`;
}

function placementProblem(slot: Slot, expr: Expr): string | null {
  if (slot.role === 'bytes-answer') {
    return bareName(expr) === 'bytes' ? null : `${slot.at}: a bytes envelope answers "bytes"`;
  }
  if (primitivesIn(expr).includes('bytes')) {
    return `${slot.at}: "bytes" is only the answer of a bytes envelope`;
  }
  return unitProblem(slot, expr);
}

function slotProblems(slot: Slot, file: PointsFile): string[] {
  const expr = parseExpr(slot.text);
  if (!expr) {
    return [`${slot.at}: "${slot.text}" is not a type expression`];
  }
  const unknown = refsOf(expr).filter((name) => !(name in file.types));
  const placed = placementProblem(slot, expr);
  return [
    ...unknown.map((name) => `${slot.at}: no type is named "${name}"`),
    ...(placed ? [placed] : []),
  ];
}

function enumProblems(name: string, values: readonly string[], other: string): string[] {
  const problems: string[] = [];
  if (new Set(values).size !== values.length) {
    problems.push(`${name}: a value is listed twice`);
  }
  if (!values.includes(other)) {
    problems.push(`${name}: other "${other}" is not one of its values`);
  }
  return problems;
}

function unionProblems(name: string, union: Union): string[] {
  const { tag, other } = union;
  if (tag === null) {
    return other === null ? [] : [`${name}: only a union with a tag has an other`];
  }
  if (other === null) {
    return [`${name}: a union with a tag needs an other, the unit variant an unknown tag reads as`];
  }
  return union.variants[other] === 'unit'
    ? []
    : [`${name}: other "${other}" is not a unit variant`];
}

function shapeProblems(file: PointsFile): string[] {
  return Object.entries(file.types).flatMap(([name, def]) => {
    const shape = shapeOf(def);
    const reserved = RESERVED.has(name) ? [`${name}: the generated code takes this name`] : [];
    if (shape.shape === 'enum') {
      return reserved.concat(enumProblems(name, shape.values, shape.other));
    }
    if (shape.shape === 'union') {
      return reserved.concat(unionProblems(name, shape));
    }
    return reserved;
  });
}

function edgesOf(file: PointsFile): Map<string, string[]> {
  const edges = new Map<string, string[]>();
  for (const slot of typeSlots(file)) {
    const from = slot.at.replace(/\..*/s, '');
    const expr = parseExpr(slot.text);
    edges.set(from, [...(edges.get(from) ?? []), ...(expr ? refsOf(expr) : [])]);
  }
  return edges;
}

function reachedFrom(edges: Map<string, string[]>, name: string): Set<string> {
  const seen = new Set<string>();
  const queue = [...(edges.get(name) ?? [])];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    if (!seen.has(next)) {
      seen.add(next);
      queue.push(...(edges.get(next) ?? []));
    }
  }
  return seen;
}

function recursionProblems(file: PointsFile): string[] {
  const edges = edgesOf(file);
  return Object.keys(file.types)
    .filter((name) => reachedFrom(edges, name).has(name))
    .map((name) => `${name}: a type may not contain itself`);
}

const isUnion = (def: TypeDef | undefined): boolean =>
  def !== undefined && shapeOf(def).shape === 'union';

function propsProblems(at: string, props: string, file: PointsFile): string[] {
  const def = file.types[props];
  if (!def) {
    return [`${at}: no type is named "${props}"`];
  }
  if (shapeOf(def).shape !== 'struct') {
    return [`${at}: its props "${props}" are not a struct`];
  }
  return [...reachedFrom(edgesOf(file), props)]
    .filter((name) => isUnion(file.types[name]))
    .map((name) => `${at}: its props reach "${name}", a union, which a slot does not hand`);
}

function openedSlotProblems(file: PointsFile): string[] {
  return Object.entries({ ...file.slots }).flatMap(([local, slot]) =>
    propsProblems(slotAt(local), slot.props, file),
  );
}

/** What is wrong with a contract file that zod has already parsed: an
 *  expression that does not parse or names no type, `bytes` or `unit` out of
 *  place, a recursive or reserved type, an enum or tagged union without a
 *  valid `other`, a slot whose props are not a struct or reach a union, and
 *  an example that does not fit its method. */
export function fileProblems(file: PointsFile): string[] {
  const slots = [...methodSlots(file), ...typeSlots(file)];
  const problems = [
    ...slots.flatMap((slot) => slotProblems(slot, file)),
    ...shapeProblems(file),
    ...recursionProblems(file),
    ...openedSlotProblems(file),
  ];
  return problems.length > 0 ? problems : exampleProblems(file);
}
