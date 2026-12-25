import { expect, it } from 'vitest';
import { runOrder } from './run-order';

const importsOf = (graph: Record<string, string[]>) => (id: string) => graph[id] ?? [];

it('puts a module after all it imports, in the order they are written', () => {
  const graph = importsOf({ main: ['a', 'b'], a: ['shared'], b: ['shared', 'late'] });

  expect(runOrder(['main'], graph)).toEqual(['shared', 'a', 'late', 'b', 'main']);
});

it('runs each entry in turn, and nothing twice', () => {
  const graph = importsOf({ one: ['shared'], two: ['shared'] });

  expect(runOrder(['one', 'two'], graph)).toEqual(['shared', 'one', 'two']);
});

it('comes out of a circle where the first import went in', () => {
  const graph = importsOf({ main: ['a'], a: ['b'], b: ['a'] });

  expect(runOrder(['main'], graph)).toEqual(['b', 'a', 'main']);
});
