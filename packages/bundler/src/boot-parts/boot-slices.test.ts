import { describe, expect, it } from 'vitest';
import { bootSlices } from './boot-slices';

const REACT = '/repo/node_modules/react/index.js';
const ROUTER = '/repo/node_modules/router/index.js';
const ENTRY = '/repo/node_modules/start/entry.js';

function slices(graph: Record<string, string[]>, size: number, costs: Record<string, number> = {}) {
  const [entry = ''] = Object.keys(graph);
  return bootSlices([entry], {
    importsOf: (id) => graph[id] ?? [],
    costOf: (id) => costs[id] ?? 1,
    size,
  });
}

describe('bootSlices', () => {
  it('begins a part once the one before costs enough, and leaves the rest to the entry', () => {
    const graph = { main: ['a', 'b', 'c', 'd'] };

    expect(slices(graph, 2)).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('gives a costly module a part of its own', () => {
    const graph = { main: ['heavy', 'b', 'c'] };

    expect(slices(graph, 2, { heavy: 5 })).toEqual([['heavy'], ['b', 'c']]);
  });

  it('puts the installed packages first, though the client is imported before them', () => {
    const graph = { main: ['kit', ROUTER], kit: ['tokens'], [ROUTER]: [REACT] };

    expect(slices(graph, 2)).toEqual([
      [REACT, ROUTER],
      ['tokens', 'kit'],
    ]);
  });

  it('counts an installed package that imports the client as part of the client', () => {
    const graph = { [ENTRY]: ['routes', REACT] };

    expect(slices(graph, 1)).toEqual([[REACT], ['routes'], [ENTRY]]);
  });

  it('keeps modules that import each other in one part', () => {
    const graph = { main: ['a', 'late'], a: ['b'], b: ['a', 'c'], c: ['a'] };

    expect(slices(graph, 1)).toEqual([['c', 'b', 'a'], ['late'], ['main']]);
  });
});
