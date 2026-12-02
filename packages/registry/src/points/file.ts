import { z } from 'zod';
import { REVERSE_DNS_ID } from '../manifest/v2.ts';

/** The version of the contract file format, and of its published JSON Schema. */
export const POINTS_SCHEMA_VERSION = 1;

/** The definer of the points the core itself calls, whose names are bare. */
export const CORE_DEFINER = 'core';

const Kebab = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, 'not kebab-case');
const TypeName = z.string().regex(/^[A-Z][A-Za-z0-9]*$/, 'not PascalCase');
const Doc = z.string().nonempty();
const Expr = z
  .string()
  .nonempty()
  .describe('A type expression: a primitive, a type name, T?, [T] or {T}.');

export const Field = z.union([
  Expr,
  z.strictObject({
    type: Expr,
    doc: Doc.optional(),
    aliases: z.array(z.string().nonempty()).optional(),
    omit: z
      .enum(['none', 'empty'])
      .optional()
      .describe('Leave the key out when it is null (none) or empty (empty) instead of writing it.'),
    deprecated: z.boolean().optional(),
    secret: z.boolean().optional(),
  }),
]);
export type Field = z.infer<typeof Field>;

const Fields = z.record(z.string().nonempty(), Field);

const StructType = z.strictObject({ doc: Doc.optional(), fields: Fields });
const EnumType = z.strictObject({
  doc: Doc.optional(),
  enum: z.array(z.string().nonempty()).min(1),
  other: z.string().describe('The value an unknown string reads as.'),
});
const UnionType = z.strictObject({
  doc: Doc.optional(),
  union: z.record(z.string().nonempty(), z.union([Expr, z.strictObject({ fields: Fields })])),
  tag: z
    .string()
    .nonempty()
    .optional()
    .describe('The key that names the variant. Without it the union is externally tagged.'),
  other: z.string().optional().describe('The unit variant an unknown tag reads as.'),
});

export const TypeDef = z.union([StructType, EnumType, UnionType]);
export type TypeDef = z.infer<typeof TypeDef>;

const Example = z.strictObject({ ask: z.json().optional(), answer: z.json().optional() });

export const Envelope = z.enum(['result', 'bare', 'bytes']);
export type Envelope = z.infer<typeof Envelope>;

export const MethodDef = z.strictObject({
  ask: Expr.optional().describe('Left out when the consumer sends no ask: it sends {}.'),
  answer: Expr,
  envelope: Envelope.optional().describe('result ({"Ok": T} or {"Err": text}) unless stated.'),
  optional: z.boolean().optional(),
  limits: z
    .strictObject({
      askBytes: z.number().int().positive().optional(),
      seconds: z.number().int().positive().optional(),
    })
    .optional(),
  doc: Doc.optional(),
  examples: z.array(Example).optional(),
});
export type MethodDef = z.infer<typeof MethodDef>;

export const Answers = z.enum(['one', 'named', 'every']);
export type Answers = z.infer<typeof Answers>;

export const PointContract = z.strictObject({
  version: z.number().int().positive().describe('The major: the same number as the manifests.'),
  revision: z.number().int().positive().describe('+1 for each additive change within the major.'),
  answers: Answers,
  doc: Doc.optional(),
  methods: z.record(z.string().nonempty(), MethodDef),
});
export type PointContract = z.infer<typeof PointContract>;

const SlotLocal = z
  .string()
  .regex(/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$/, 'not kebab-case words joined by dots');

/** A place the definer's own pages open for other modules to fill, named
 *  `<definer>/<local name>` in a filler's `ui`. Only a panel for now: a
 *  component drawn with the props `props` names, a struct type of the file. */
export const SlotContract = z.strictObject({
  kind: z.enum(['panel']).describe('What the slot takes: panel, a component.'),
  version: z.number().int().positive().describe('The major: +1 for each breaking change.'),
  revision: z.number().int().positive().describe('+1 for each additive change within the major.'),
  props: TypeName.describe('The struct type of this file the slot hands each component.'),
  doc: Doc.optional(),
});
export type SlotContract = z.infer<typeof SlotContract>;

/** One definer's contract file: `points/<definer>.json`, the source in the
 *  definer's module and a pinned copy in every module that speaks it. */
export const PointsFile = z.strictObject({
  $schema: z.string().optional(),
  definer: z.union([z.literal(CORE_DEFINER), z.string().regex(REVERSE_DNS_ID)]),
  points: z.record(Kebab, PointContract),
  slots: z.record(SlotLocal, SlotContract).optional(),
  types: z.record(TypeName, TypeDef).default({}),
});
export type PointsFile = z.infer<typeof PointsFile>;

/** The name a manifest gives a point: bare for the core's, `<definer>/<name>`
 *  for a module's. */
export const pointName = (definer: string, local: string): string =>
  definer === CORE_DEFINER ? local : `${definer}/${local}`;

/** The definer and local name a manifest's point name stands for. */
export function splitPoint(name: string): { definer: string; local: string } {
  const slash = name.indexOf('/');
  return slash < 0
    ? { definer: CORE_DEFINER, local: name }
    : { definer: name.slice(0, slash), local: name.slice(slash + 1) };
}
