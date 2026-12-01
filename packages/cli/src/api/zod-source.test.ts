import { describe, expect, it } from 'vitest';
import { refsOf, zodSource } from './zod-source';

describe('zodSource', () => {
  it('parses a field the schema does not require as optional, and a nullable one as nullish', () => {
    const source = zodSource({
      type: 'object',
      properties: {
        body: { type: 'string' },
        tag: { type: 'string' },
        pinned: { anyOf: [{ type: 'boolean' }, { type: 'null' }] },
      },
      required: ['body'],
    });

    expect(source).toBe(
      'z.object({ body: z.string(), tag: z.string().optional(), pinned: z.boolean().nullish() })',
    );
  });

  it('names a referenced type by the schema declared for it', () => {
    const source = zodSource({ type: 'array', items: { $ref: '#/types/Note' } });

    expect(source).toBe('z.array(Note)');
  });

  it('parses an enum of unit variants by their wire names', () => {
    const source = zodSource({ enum: ['none', "it's"] });

    expect(source).toBe(String.raw`z.enum(['none', 'it\'s'])`);
  });

  it('parses a map as a record keyed by string', () => {
    const source = zodSource({ type: 'object', additionalProperties: { type: 'integer' } });

    expect(source).toBe('z.record(z.string(), z.number().int())');
  });

  it('quotes a property that is not an identifier', () => {
    const source = zodSource({
      type: 'object',
      properties: { 'x-id': { type: 'string' } },
      required: ['x-id'],
    });

    expect(source).toBe("z.object({ 'x-id': z.string() })");
  });

  it('parses a nullable value outside an object as nullable, whichever side the null is on', () => {
    const source = zodSource({ anyOf: [{ type: 'null' }, { type: 'string' }] });

    expect(source).toBe('z.string().nullable()');
  });

  it('parses any other union as a union of its members', () => {
    const source = zodSource({
      anyOf: [{ type: 'string' }, { type: 'integer' }, { type: 'null' }],
    });

    expect(source).toBe('z.union([z.string(), z.number().int(), z.null()])');
  });

  it('takes anything a schema does not describe', () => {
    const source = zodSource({});

    expect(source).toBe('z.unknown()');
  });
});

describe('refsOf', () => {
  it('finds the types a schema reaches through its fields', () => {
    const refs = refsOf({
      type: 'object',
      properties: { devices: { type: 'array', items: { $ref: '#/types/Device' } } },
    });

    expect(refs).toEqual(['Device']);
  });
});
