import { expect, it } from 'vitest';
import type { JsonSchema } from './api-table';
import { refsOf, zodSource } from './zod-source';

const TEXT: JsonSchema = { type: 'string' };
const COUNT: JsonSchema = { type: 'integer' };
const NULL: JsonSchema = { type: 'null' };
const FLAG: JsonSchema = { type: 'boolean' };
const FIELDS = { body: TEXT, tag: TEXT, 'x-id': COUNT, on: { anyOf: [FLAG, NULL] } };

const CASES: [string, JsonSchema, string][] = [
  [
    'a field the schema does not require as optional, a nullable one as nullish, a name that is no identifier in quotes',
    { type: 'object', properties: FIELDS, required: ['body', 'x-id'] },
    "z.object({ body: z.string(), tag: z.string().optional(), 'x-id': z.number().int(), on: z.boolean().nullish() })",
  ],
  ['an object with no field', { type: 'object' }, 'z.object({})'],
  [
    'a referenced type by its name',
    { type: 'array', items: { $ref: '#/types/Note' } },
    'z.array(Note)',
  ],
  ['a list of anything', { type: 'array' }, 'z.array(z.unknown())'],
  ['an enum by its wire names', { enum: ['none', "it's"] }, String.raw`z.enum(['none', 'it\'s'])`],
  [
    'a map as a record keyed by string',
    { type: 'object', additionalProperties: COUNT },
    'z.record(z.string(), z.number().int())',
  ],
  [
    'a nullable value, whichever side the null is on',
    { anyOf: [NULL, TEXT] },
    'z.string().nullable()',
  ],
  ['a union of two', { anyOf: [TEXT, COUNT] }, 'z.union([z.string(), z.number().int()])'],
  [
    'a union of more, null among them',
    { anyOf: [TEXT, COUNT, NULL] },
    'z.union([z.string(), z.number().int(), z.null()])',
  ],
  ['anything for a schema that describes nothing', {}, 'z.unknown()'],
];

it.each(CASES)('parses %s', (_, schema, source) => {
  expect(zodSource(schema)).toBe(source);
});

it('finds the types a schema reaches through its fields', () => {
  const devices = { type: 'array' as const, items: { $ref: '#/types/Device' } };

  expect(refsOf({ type: 'object', properties: { devices } })).toEqual(['Device']);
});
