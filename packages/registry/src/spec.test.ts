import { describe, expect, it } from 'vitest';
import { REGISTRY_API_VERSION } from './documents/index.ts';
import { MODULE_SCHEMA_VERSION } from './manifest/index.ts';
import { POINTS_SCHEMA_VERSION } from './points/index.ts';
import {
  type JsonSchema,
  jsonSchema,
  publishesSchema,
  SCHEMA_NAMES,
  schemaPath,
  schemaVersionOf,
} from './spec.ts';

function closedNodes(node: unknown): unknown[] {
  if (typeof node !== 'object' || node === null) {
    return [];
  }
  const own = Object.entries(node).filter(
    ([key, value]) => key === 'additionalProperties' && value === false,
  );
  return [...own, ...Object.values(node).flatMap(closedNodes)];
}

describe('the version a document belongs to', () => {
  it('is the one of its own contract', () => {
    expect(SCHEMA_NAMES.map((name) => [name, schemaVersionOf(name)])).toEqual([
      ['manifest', MODULE_SCHEMA_VERSION],
      ['registry', REGISTRY_API_VERSION],
      ['index', REGISTRY_API_VERSION],
      ['module', REGISTRY_API_VERSION],
      ['points', POINTS_SCHEMA_VERSION],
    ]);
  });

  it('is in the path its schema is published at', () => {
    expect(schemaPath('index')).toBe(`/schemas/${REGISTRY_API_VERSION}/index.json`);
    expect(schemaPath('manifest', 2)).toBe('/schemas/2/manifest.json');
  });
});

describe('the published schemas', () => {
  it.each(SCHEMA_NAMES)('hold %s, open to the fields a later version adds', (name) => {
    const schema = jsonSchema(name);

    expect(schema?.$id).toBe(`https://modules.kroma.tv${schemaPath(name)}`);
    expect(closedNodes(schema)).toEqual([]);
  });

  it('are a list for the index, and an object for every other document', () => {
    const types = SCHEMA_NAMES.map((name) => jsonSchema(name)?.type);

    expect(types).toEqual(['object', 'object', 'array', 'object', 'object']);
  });

  it('keep the fields and the lists of the contract they are read from', () => {
    const schema: JsonSchema | null = jsonSchema('points', POINTS_SCHEMA_VERSION, 'https://h');

    expect(schema?.$id).toBe(`https://h/schemas/${POINTS_SCHEMA_VERSION}/points.json`);
    expect(schema?.required).toEqual(expect.arrayContaining(['definer', 'points']));
  });

  it.each(SCHEMA_NAMES)('are none for a version of %s nobody published', (name) => {
    expect(publishesSchema(name, schemaVersionOf(name))).toBe(true);
    expect(publishesSchema(name, 999)).toBe(false);
    expect(jsonSchema(name, 999)).toBeNull();
  });
});
