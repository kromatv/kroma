import { describe, expect, it } from 'vitest';
import { affected } from './rust-affected';
import { dependencyGraph } from './rust-graph';

const graph = dependencyGraph();

describe('dependencyGraph', () => {
  it('reads a server crate inherited workspace dependencies as edges', () => {
    expect(graph['server:kroma-db']).toContain('server:kroma-domain');
  });

  it('links a module to the server crates its manifest names by path', () => {
    expect(graph['tv.kroma.vpn']).toContain('server:kroma');
  });

  it('reaches no module from the engine, which only the server links', () => {
    const hit = affected(['server/crates/kroma-engine/src/lib.rs'], graph);

    expect(hit.filter((id) => !id.startsWith('server'))).toEqual([]);
  });

  it('reaches every module that links the SDK from the crates the SDK is built on', () => {
    const hit = affected(['server/crates/kroma-module-wire/src/lib.rs'], graph);
    const linked = Object.keys(graph).filter((id) =>
      graph[id]?.some((dep) => dep === 'server:kroma' || dep === 'server:kroma-module-sdk'),
    );

    expect(linked.length).toBeGreaterThan(10);
    expect(hit).toEqual(expect.arrayContaining(linked));
  });

  it('leaves a module that links no crate of the SDK alone when the SDK changes', () => {
    const hit = affected(['server/crates/kroma-module-wire/src/lib.rs'], graph);

    expect(hit).not.toContain('tv.kroma.scene');
  });

  it('checks the shared libraries when the SDK changes, for the recycle bin links it', () => {
    const hit = affected(['server/crates/kroma-module-wire/src/lib.rs'], graph);

    expect(graph.lib).toContain('server:kroma-module-host');
    expect(hit).toContain('lib');
  });
});
