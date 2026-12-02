import type { MethodDef, PointContract, PointsFile, SlotContract } from './file.ts';
import { type Expr, exprText, parseExpr } from './expr.ts';
import {
  askBytesOf,
  envelopeOf,
  type FieldSpec,
  type Fields,
  fieldSpec,
  type Shape,
  shapeOf,
  type Variant,
} from './model.ts';

/** One difference between two versions of a contract, and whether a reader
 *  built on the old one still reads the new one. Wording, examples and other
 *  cosmetics are not changes. */
export interface Change {
  level: 'additive' | 'breaking';
  at: string;
  what: string;
}

interface Ctx {
  old: PointsFile['types'];
  next: PointsFile['types'];
  at: string;
  seen: Set<string>;
}

type Union = Extract<Shape, { shape: 'union' }>;

const change = (level: Change['level'], ctx: Ctx, what: string): Change[] => [
  { level, at: ctx.at, what },
];
const additive = (ctx: Ctx, what: string): Change[] => change('additive', ctx, what);
const breaking = (ctx: Ctx, what: string): Change[] => change('breaking', ctx, what);
const within = (ctx: Ctx, step: string): Ctx => ({ ...ctx, at: `${ctx.at}${step}` });

interface Keyed<T> {
  gone: (key: string) => Change[];
  added: (key: string) => Change[];
  both: (key: string, a: T, b: T) => Change[];
}

function keyed<T>(
  old: Readonly<Record<string, T>>,
  next: Readonly<Record<string, T>>,
  each: Keyed<T>,
): Change[] {
  const removed = Object.keys(old).filter((key) => !(key in next));
  const kept = Object.entries(old).flatMap(([key, a]) => {
    const b = next[key];
    return b === undefined ? [] : each.both(key, a, b);
  });
  const added = Object.keys(next).filter((key) => !(key in old));
  return [...removed.flatMap(each.gone), ...kept, ...added.flatMap(each.added)];
}

function fieldsOfVariant(variant: Variant, types: PointsFile['types']): Fields | null {
  if (typeof variant !== 'string') {
    return variant.fields;
  }
  const expr = parseExpr(variant);
  const def = expr?.kind === 'ref' ? types[expr.name] : undefined;
  const shape = def ? shapeOf(def) : null;
  return shape?.shape === 'struct' ? shape.fields : null;
}

function structChanges(a: Fields, b: Fields, ctx: Ctx): Change[] {
  return keyed(a, b, {
    gone: (key) => breaking(within(ctx, `.${key}`), 'field removed'),
    added: (key) => additive(within(ctx, `.${key}`), 'field added'),
    both: (key, fa, fb) => fieldChanges(fieldSpec(fa), fieldSpec(fb), within(ctx, `.${key}`)),
  });
}

function omitChanges(a: FieldSpec['omit'], b: FieldSpec['omit'], ctx: Ctx): Change[] {
  if (a === b) {
    return [];
  }
  if (b === null) {
    return additive(ctx, 'now always written');
  }
  return breaking(ctx, `now left out when ${b}`);
}

function fieldChanges(a: FieldSpec, b: FieldSpec, ctx: Ctx): Change[] {
  const lost = a.aliases.filter((alias) => !b.aliases.includes(alias));
  const gained = b.aliases.filter((alias) => !a.aliases.includes(alias));
  return [
    ...lost.flatMap((alias) => breaking(ctx, `alias ${alias} removed`)),
    ...gained.flatMap((alias) => additive(ctx, `alias ${alias} added`)),
    ...omitChanges(a.omit, b.omit, ctx),
    ...textChanges(a.type, b.type, ctx),
  ];
}

function enumChanges(a: readonly string[], b: readonly string[], ctx: Ctx): Change[] {
  return [
    ...a.filter((v) => !b.includes(v)).flatMap((v) => breaking(ctx, `value ${v} removed`)),
    ...b.filter((v) => !a.includes(v)).flatMap((v) => additive(ctx, `value ${v} added`)),
  ];
}

function variantChanges(a: Variant, b: Variant, ctx: Ctx): Change[] {
  const fa = fieldsOfVariant(a, ctx.old);
  const fb = fieldsOfVariant(b, ctx.next);
  if (fa && fb) {
    return structChanges(fa, fb, ctx);
  }
  return typeof a === 'string' && typeof b === 'string'
    ? textChanges(a, b, ctx)
    : breaking(ctx, 'variant changed shape');
}

function unionChanges(a: Union, b: Union, ctx: Ctx): Change[] {
  const header = [
    ...(a.tag === b.tag ? [] : breaking(ctx, `tag ${a.tag ?? 'none'} became ${b.tag ?? 'none'}`)),
    ...(a.other === b.other
      ? []
      : breaking(ctx, `other ${a.other ?? 'none'} became ${b.other ?? 'none'}`)),
  ];
  return [
    ...header,
    ...keyed(a.variants, b.variants, {
      gone: (key) => breaking(within(ctx, `.${key}`), 'variant removed'),
      added: (key) =>
        b.tag === null
          ? breaking(within(ctx, `.${key}`), 'variant added to an externally tagged union')
          : additive(within(ctx, `.${key}`), 'variant added'),
      both: (key, va, vb) => variantChanges(va, vb, within(ctx, `.${key}`)),
    }),
  ];
}

function shapeChanges(a: Shape, b: Shape, ctx: Ctx): Change[] {
  if (a.shape === 'struct' && b.shape === 'struct') {
    return structChanges(a.fields, b.fields, ctx);
  }
  if (a.shape === 'enum' && b.shape === 'enum') {
    const other = a.other === b.other ? [] : breaking(ctx, `other ${a.other} became ${b.other}`);
    return [...other, ...enumChanges(a.values, b.values, ctx)];
  }
  if (a.shape === 'union' && b.shape === 'union') {
    return unionChanges(a, b, ctx);
  }
  return breaking(ctx, `a ${a.shape} became a ${b.shape}`);
}

function refChanges(a: string, b: string, ctx: Ctx): Change[] {
  const pair = `${a}>${b}`;
  const da = ctx.old[a];
  const db = ctx.next[b];
  if (ctx.seen.has(pair) || !da || !db) {
    return [];
  }
  ctx.seen.add(pair);
  return shapeChanges(shapeOf(da), shapeOf(db), ctx);
}

const innerOf = (e: Expr): Expr | null => (e.kind === 'list' || e.kind === 'map' ? e.of : null);

function requiredChanges(a: Expr, b: Expr, ctx: Ctx): Change[] {
  if (a.kind === 'ref' && b.kind === 'ref') {
    return refChanges(a.name, b.name, ctx);
  }
  const ia = innerOf(a);
  const ib = innerOf(b);
  if (a.kind === b.kind && ia && ib) {
    return exprChanges(ia, ib, ctx);
  }
  return exprText(a) === exprText(b) ? [] : breaking(ctx, `${exprText(a)} became ${exprText(b)}`);
}

function exprChanges(a: Expr, b: Expr, ctx: Ctx): Change[] {
  if (a.kind === 'optional' && b.kind === 'optional') {
    return exprChanges(a.of, b.of, ctx);
  }
  if (a.kind === 'optional') {
    const note = additive(
      ctx,
      'no longer optional: an old writer may still send null, read as the default',
    );
    return [...note, ...exprChanges(a.of, b, ctx)];
  }
  if (b.kind === 'optional') {
    return [
      ...breaking(ctx, 'became optional: an old reader fails on null'),
      ...exprChanges(a, b.of, ctx),
    ];
  }
  return requiredChanges(a, b, ctx);
}

function textChanges(a: string, b: string, ctx: Ctx): Change[] {
  const ea = parseExpr(a);
  const eb = parseExpr(b);
  return ea && eb ? exprChanges(ea, eb, ctx) : [];
}

function askChanges(a: string | undefined, b: string | undefined, ctx: Ctx): Change[] {
  if (a !== undefined && b !== undefined) {
    return textChanges(a, b, ctx);
  }
  if (a === b) {
    return [];
  }
  const fa = a === undefined ? {} : fieldsOfVariant(a, ctx.old);
  const fb = b === undefined ? {} : fieldsOfVariant(b, ctx.next);
  return fa && fb ? structChanges(fa, fb, ctx) : breaking(ctx, 'the ask changed shape');
}

function optionalChanges(a: MethodDef, b: MethodDef, ctx: Ctx): Change[] {
  if (Boolean(a.optional) === Boolean(b.optional)) {
    return [];
  }
  return breaking(ctx, b.optional ? 'became optional' : 'became required');
}

function limitChanges(a: MethodDef, b: MethodDef, ctx: Ctx): Change[] {
  const grown = askBytesOf(b) - askBytesOf(a);
  if (grown === 0) {
    return [];
  }
  return change(grown > 0 ? 'additive' : 'breaking', ctx, `askBytes became ${askBytesOf(b)}`);
}

function methodChanges(a: MethodDef, b: MethodDef, ctx: Ctx): Change[] {
  const envelope =
    envelopeOf(a) === envelopeOf(b)
      ? []
      : breaking(ctx, `envelope ${envelopeOf(a)} became ${envelopeOf(b)}`);
  return [
    ...optionalChanges(a, b, ctx),
    ...envelope,
    ...limitChanges(a, b, ctx),
    ...askChanges(a.ask, b.ask, within(ctx, ' ask')),
    ...textChanges(a.answer, b.answer, within(ctx, ' answer')),
  ];
}

function pointChanges(a: PointContract, b: PointContract, ctx: Ctx): Change[] {
  const answers =
    a.answers === b.answers ? [] : breaking(ctx, `answers ${a.answers} became ${b.answers}`);
  return [
    ...answers,
    ...keyed(a.methods, b.methods, {
      gone: (key) => breaking(within(ctx, `/${key}`), 'method removed'),
      added: (key) =>
        b.methods[key]?.optional
          ? additive(within(ctx, `/${key}`), 'optional method added')
          : breaking(within(ctx, `/${key}`), 'required method added'),
      both: (key, ma, mb) => methodChanges(ma, mb, within(ctx, `/${key}`)),
    }),
  ];
}

const kindChanges = (a: string, b: string, ctx: Ctx): Change[] =>
  a === b ? [] : breaking(ctx, `kind ${a} became ${b}`);

function slotChanges(a: SlotContract, b: SlotContract, ctx: Ctx): Change[] {
  return [
    ...kindChanges(a.kind, b.kind, ctx),
    ...refChanges(a.props, b.props, within(ctx, ' props')),
  ];
}

/** Where a change to the slot `local` is reported: apart from every point's. */
export const slotAt = (local: string): string => `slot ${local}`;

/** How `next` differs from `old`, by the rules every reader of a point or a
 *  slot relies on: what a reader built on `old` can still read is additive,
 *  anything else breaking. Type names are not on the wire, so renaming one is
 *  no change. */
export function compat(old: PointsFile, next: PointsFile): Change[] {
  const ctxOf = (at: string): Ctx => ({ old: old.types, next: next.types, at, seen: new Set() });
  return [
    ...keyed(old.points, next.points, {
      gone: (point) => breaking(ctxOf(point), 'point removed'),
      added: (point) => additive(ctxOf(point), 'point added'),
      both: (point, a, b) => pointChanges(a, b, ctxOf(point)),
    }),
    ...keyed(old.slots ?? {}, next.slots ?? {}, {
      gone: (local) => breaking(ctxOf(slotAt(local)), 'removed'),
      added: (local) => additive(ctxOf(slotAt(local)), 'added'),
      both: (local, a, b) => slotChanges(a, b, ctxOf(slotAt(local))),
    }),
  ];
}

/** The changes that belong to one point. */
export function changesOf(changes: readonly Change[], point: string): Change[] {
  return changes.filter((c) => c.at === point || c.at.startsWith(`${point}/`));
}

/** The changes that belong to one slot. */
export function slotChangesOf(changes: readonly Change[], local: string): Change[] {
  const at = slotAt(local);
  return changes.filter((c) => c.at === at || c.at.startsWith(`${at} `));
}
