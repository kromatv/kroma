export interface ModuleGraph {
  importersOf(file: string): Iterable<string>;
  isTest(file: string): boolean;
}

function step(graph: ModuleGraph, frontier: readonly string[], seen: Set<string>): string[] {
  const next: string[] = [];
  for (const file of frontier) {
    for (const importer of graph.importersOf(file)) {
      if (!seen.has(importer)) {
        seen.add(importer);
        next.push(importer);
      }
    }
  }
  return next;
}

/** Every module that reaches `source` through the imports the graph has seen, nearest first. */
export function importersAbove(graph: ModuleGraph, source: string): string[] {
  const seen = new Set([source]);
  const found: string[] = [];
  let frontier = [source];
  while (frontier.length > 0) {
    frontier = step(graph, frontier, seen);
    found.push(...frontier);
  }
  return found;
}

/** The test files among `importersAbove`, so a run that stops at the first failure stops early. */
export const nearestTests = (graph: ModuleGraph, source: string): string[] =>
  importersAbove(graph, source).filter((file) => graph.isTest(file));
