import { describe, expect, it } from 'vitest';
import { affected } from './rust-affected';
import { dependencyGraph } from './rust-graph';

const graph = dependencyGraph();

describe('dependencyGraph', () => {
  it('reads a crate’s inherited workspace dependencies as edges', () => {
    expect(graph['server:kroma-db']).toContain('server:kroma-domain');
  });

  it('holds the server alone', () => {
    expect(Object.keys(graph).filter((id) => !/^server(:|$)/.test(id))).toEqual([]);
  });

  it('reaches nothing a module links from the engine, which only the server links', () => {
    const hit = affected(['server/crates/kroma-engine/src/lib.rs'], graph);

    expect(hit).not.toContain('server:kroma');
  });

  it('reaches what a module links from the crates it is built on', () => {
    const hit = affected(['server/crates/kroma-module-wire/src/lib.rs'], graph);

    expect(hit).toContain('server:kroma');
  });
});
