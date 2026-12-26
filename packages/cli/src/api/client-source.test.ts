import { describe, expect, it } from 'vitest';
import type { ApiRoute, ApiTable } from './api-table';
import { clientSource } from './client-source';

const NOTE = {
  type: 'object' as const,
  properties: { body: { type: 'string' as const } },
  required: ['body'],
};

function route(
  overrides: Partial<ApiRoute> & Pick<ApiRoute, 'name' | 'method' | 'path'>,
): ApiRoute {
  return { params: [], ...overrides };
}

const ITEM = { name: 'item', schema: { type: 'string' as const } };

const TABLE: ApiTable = {
  routes: [
    route({
      name: 'list',
      method: 'GET',
      path: '/notes/{item}',
      params: [ITEM],
      answer: { type: 'array', items: { $ref: '#/types/Note' } },
    }),
    route({
      name: 'add_note',
      method: 'POST',
      path: '/notes/{item}',
      params: [ITEM],
      body: { $ref: '#/types/Note' },
      answer: { $ref: '#/types/Note' },
    }),
    route({
      name: 'remove',
      method: 'DELETE',
      path: '/notes/{item}/{id}',
      params: [ITEM, { name: 'id', schema: { type: 'integer' } }],
    }),
    route({
      name: 'tag',
      method: 'PUT',
      path: '/tags',
      body: { type: 'array', items: { type: 'string' } },
    }),
  ],
  types: { Note: NOTE },
};

describe('clientSource', () => {
  it('declares a schema and a type for every type the routes reach', () => {
    const source = clientSource(TABLE, '@kromatv/sdk');

    expect(source).toContain("import { useModuleMutation, useModuleQuery } from '@kromatv/sdk';");
    expect(source).toContain('export const Note = z.object({\n  body: z.string(),\n});');
    expect(source).toContain('export type Note = z.infer<typeof Note>;');
    expect(source).toContain("from '@kromatv/sdk';");
  });

  it('reads a GET route with a query hook taking its path parameters', () => {
    const source = clientSource(TABLE, '@kromatv/sdk');

    expect(source).toContain(
      "export function useList(params: { item: string }) {\n  return useModuleQuery({ path: '/notes/{item}', answer: z.array(Note) }, params);\n}",
    );
  });

  it('takes the path parameters and the body fields of a mutation as one input', () => {
    const source = clientSource(TABLE, '@kromatv/sdk');

    expect(source).toContain(
      'export function useAddNote() {\n  return useModuleMutation<{ item: string } & Note, Note>({',
    );
    expect(source).toContain("body: 'fields',");
  });

  it('refreshes the reads whose path leads to the one a mutation changes', () => {
    const source = clientSource(TABLE, '@kromatv/sdk');

    expect(source).toContain(
      "path: '/notes/{item}/{id}',\n    params: ['item', 'id'],\n    body: null,\n    answer: null,\n    touches: ['/notes/{item}'],",
    );
  });

  it('carries a body that is not an object under body, declared beside its hook', () => {
    const source = clientSource(TABLE, '@kromatv/sdk');

    expect(source).toContain('const tagBody = z.array(z.string());');
    expect(source).toContain('useModuleMutation<{ body: z.infer<typeof tagBody> }, void>');
  });

  it('takes anything for a type the table refers to and does not describe', () => {
    const source = clientSource(
      { ...TABLE, types: { Box: { $ref: '#/types/Gone' } } },
      '@kromatv/sdk',
    );

    expect(source).toContain('export const Gone = z.unknown();');
  });

  it('gives a GET route with no answer no hook', () => {
    const ping = { routes: [route({ name: 'ping', method: 'GET', path: '/ping' })], types: {} };

    expect(clientSource(ping, '@kromatv/sdk')).not.toContain('usePing');
  });

  it('imports only the hooks and the zod the generated code uses', () => {
    const reads = {
      routes: [route({ name: 'all', method: 'GET', path: '/notes', answer: NOTE })],
      types: {},
    };
    const drops = {
      routes: [route({ name: 'drop', method: 'DELETE', path: '/z.json' })],
      types: {},
    };

    const readSource = clientSource(reads, '@kromatv/sdk');
    const dropSource = clientSource(drops, '@kromatv/sdk');

    expect(readSource).toContain(
      "import { useModuleQuery } from '@kromatv/sdk';\nimport { z } from 'zod';",
    );
    expect(dropSource).toContain(
      "import { useModuleMutation } from '@kromatv/sdk';\n\nexport function useDrop()",
    );
  });

  it('refuses two routes with one name, which would be one hook', () => {
    const twice = {
      routes: [
        route({ name: 'list', method: 'GET', path: '/a' }),
        route({ name: 'list', method: 'GET', path: '/b' }),
      ],
      types: {},
    };

    expect(() => clientSource(twice, '@kromatv/sdk')).toThrow('two routes are named list');
  });

  it('declares a type before the types that refer to it', () => {
    const albums = {
      routes: [],
      types: {
        Album: { type: 'array' as const, items: { $ref: '#/types/Track' } },
        Track: { type: 'string' as const },
      },
    };

    const source = clientSource(albums, '@kromatv/sdk');

    expect(source.match(/export const \w+/g)).toEqual(['export const Track', 'export const Album']);
  });

  it('refuses a type that refers to itself', () => {
    const looped = {
      routes: [],
      types: { Tree: { type: 'array' as const, items: { $ref: '#/types/Tree' } } },
    };

    expect(() => clientSource(looped, '@kromatv/sdk')).toThrow('Tree refers to itself');
  });
});
