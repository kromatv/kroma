import { dependents, type Graph } from './graph';

// The deepest owning directory wins.
export function directlyChanged(changedPaths: string[], graph: Graph): Set<string> {
  const hit = new Set<string>();
  for (const path of changedPaths) {
    let owner: string | null = null;
    let ownerDirLength = -1;
    for (const project of graph.projects) {
      const inside = path === project.dir || path.startsWith(`${project.dir}/`);
      if (inside && project.dir.length > ownerDirLength) {
        owner = project.name;
        ownerDirLength = project.dir.length;
      }
    }
    if (owner) {
      hit.add(owner);
    }
  }
  return hit;
}

export function affected(changedPaths: string[], graph: Graph): Set<string> {
  const result = directlyChanged(changedPaths, graph);
  const reverse = dependents(graph);
  const queue = [...result];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) {
      continue;
    }
    for (const dependent of reverse.get(current) ?? []) {
      if (!result.has(dependent)) {
        result.add(dependent);
        queue.push(dependent);
      }
    }
  }
  return result;
}
